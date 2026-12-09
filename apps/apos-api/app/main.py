"""APOS local API.

Health and development-environment status plus the Phase 4 local conversion
service. The API binds to loopback only. Conversion requests are bounded,
written to isolated temporary directories and never stored in a database.
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
import shutil
import tempfile
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.middleware.trustedhost import TrustedHostMiddleware

from . import devstatus
from .conversion.config import MAX_REQUEST_BYTES, conversion_temp_root
from .conversion.errors import ConversionError
from .conversion.jobs import job_store
from .conversion.router import router as conversion_router
from .security.router import router as security_router
from .inspect.router import router as inspect_router
from .pages.router import router as pages_router
from .forms.router import router as forms_router
from .redact.router import router as redact_router
from .passport.router import router as passport_router

API_VERSION = "0.6.0"

APP_ENV = os.getenv("APOS_ENV", "development").strip().lower()
IS_PRODUCTION = APP_ENV == "production"
DEV_ENDPOINTS_ENABLED = not IS_PRODUCTION or os.getenv(
    "APOS_ENABLE_DEV_ENDPOINTS", "0"
).strip() == "1"

logger = logging.getLogger("apos.api")

# Loopback-only by default. A deployment behind a reverse proxy can add its
# public hostname through APOS_ALLOWED_HOSTS. This prevents DNS-rebinding
# requests from reaching the local processing service with an attacker-controlled
# Host header.
ALLOWED_HOSTS = [
    host.strip()
    for host in os.getenv(
        "APOS_ALLOWED_HOSTS", "127.0.0.1,localhost,::1,testserver"
    ).split(",")
    if host.strip()
]

# Development defaults. Production supplies the exact public origin through
# APOS_ALLOWED_ORIGINS; wildcard origins are rejected by configuration review.
# The deployed apos.nxtgensec.org workspace is allowed by default because the
# documented APOS design is: the public site drives the local processing
# service running on the visitor's own machine (loopback only).
ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "APOS_ALLOWED_ORIGINS",
        "http://127.0.0.1:5173,http://localhost:5173,"
        "http://127.0.0.1:4173,http://localhost:4173,"
        "https://apos.nxtgensec.org",
    ).split(",")
    if origin.strip()
]


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Clean expired conversion outputs even when no request arrives."""

    job_store.cleanup_expired()
    job_store.cleanup_orphan_directories(conversion_temp_root())

    async def cleanup_loop() -> None:
        while True:
            await asyncio.sleep(60)
            await run_in_threadpool(job_store.cleanup_expired)
            await run_in_threadpool(
                job_store.cleanup_orphan_directories,
                conversion_temp_root(),
            )

    task = asyncio.create_task(cleanup_loop())
    try:
        yield
    finally:
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            pass


app = FastAPI(
    title="APOS API",
    version=API_VERSION,
    docs_url=None if IS_PRODUCTION else "/api/docs",
    redoc_url=None,
    openapi_url=None if IS_PRODUCTION else "/api/openapi.json",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


@app.middleware("http")
async def private_network_preflight(request: Request, call_next):
    """Answer Chrome's Private Network Access preflight.

    A public page (apos.nxtgensec.org) calling this loopback service sends an
    OPTIONS preflight with Access-Control-Request-Private-Network. The browser
    blocks the request unless the response echoes Allow-Private-Network: true.
    Only preflight requests are answered here; ordinary requests pass through
    and CORS still restricts who may call.
    """
    if (
        request.method == "OPTIONS"
        and request.headers.get("access-control-request-private-network") == "true"
    ):
        response = await call_next(request)
        response.headers["Access-Control-Allow-Private-Network"] = "true"
        return response
    return await call_next(request)
@app.middleware("http")
async def guard_development_endpoints(request: Request, call_next):
    """Return 404 for development-only routes in production."""

    if request.url.path.startswith("/api/dev/") and not DEV_ENDPOINTS_ENABLED:
        return JSONResponse(
            status_code=404,
            content={"detail": {"code": "not-found", "message": "Not found."}},
            headers={"Cache-Control": "no-store"},
        )
    return await call_next(request)


# Added after CORS so it runs first and rejects a spoofed Host before any route.
app.add_middleware(TrustedHostMiddleware, allowed_hosts=ALLOWED_HOSTS)

app.include_router(conversion_router)
app.include_router(security_router)
app.include_router(inspect_router)
app.include_router(pages_router)
app.include_router(forms_router)
app.include_router(redact_router)
app.include_router(passport_router)


@app.middleware("http")
async def reject_oversized_processing_bodies(request: Request, call_next):
    """Reject oversized processing bodies before multipart parsing.

    Content-Length is advisory, so upload readers also enforce the byte budget
    while streaming. This middleware protects the spooling layer.
    """

    is_processing = request.url.path.startswith(
        "/api/convert/"
    ) or request.url.path.startswith("/api/security/") or request.url.path.startswith(
        "/api/inspect/"
    ) or request.url.path.startswith("/api/pages/") or request.url.path.startswith(
        "/api/forms/"
    ) or request.url.path.startswith("/api/redact/") or request.url.path.startswith(
        "/api/passport/"
    )
    if is_processing and request.method == "POST":
        content_length = request.headers.get("content-length")
        if content_length:
            try:
                size = int(content_length)
            except ValueError:
                return JSONResponse(
                    status_code=400,
                    content={
                        "detail": {
                            "code": "invalid-content-length",
                            "message": "The request length is invalid.",
                            "warnings": [],
                        }
                    },
                )
            if size > MAX_REQUEST_BYTES:
                return JSONResponse(
                    status_code=413,
                    content={
                        "detail": {
                            "code": "request-too-large",
                            "message": "The upload exceeds the APOS processing request limit.",
                            "warnings": [],
                        }
                    },
                )
    return await call_next(request)


@app.exception_handler(ConversionError)
async def conversion_error_handler(
    request: Request, error: ConversionError
) -> JSONResponse:
    return JSONResponse(
        status_code=error.status_code,
        content={"detail": error.as_detail()},
        headers={"Cache-Control": "no-store"},
    )


@app.get("/api/health")
def health() -> dict[str, str]:
    """Liveness check. It intentionally exposes no path or engine details."""

    return {"status": "ok", "service": "apos-api", "version": API_VERSION}


@app.get("/api/health/ready")
def readiness() -> JSONResponse:
    """Readiness check for the local processing service.

    Readiness requires a writable temporary workspace, enough free disk space
    and importable core engines. LibreOffice is reported separately because
    Office to PDF is Conditional, not a core requirement.
    """

    components: dict[str, object] = {}
    ready = True
    try:
        root = conversion_temp_root()
        with tempfile.NamedTemporaryFile(
            dir=root, prefix="apos-ready-", delete=True
        ) as handle:
            handle.write(b"ok")
            handle.flush()
        components["temporaryStorage"] = "ok"
        free_bytes = shutil.disk_usage(root).free
        components["diskFreeMb"] = round(free_bytes / (1024 * 1024))
        if free_bytes < 100 * 1024 * 1024:
            components["diskSpace"] = "low"
            ready = False
        else:
            components["diskSpace"] = "ok"
    except OSError:
        components["temporaryStorage"] = "unavailable"
        components["diskSpace"] = "unknown"
        ready = False

    try:
        import docx  # noqa: F401
        import openpyxl  # noqa: F401
        import pdfplumber  # noqa: F401
        import pptx  # noqa: F401
        import pypdf  # noqa: F401
        import reportlab  # noqa: F401

        components["coreEngines"] = "ok"
    except Exception:  # noqa: BLE001
        logger.exception("APOS readiness engine check failed")
        components["coreEngines"] = "unavailable"
        ready = False

    try:
        from .conversion.office_to_pdf import libreoffice_capability

        office = libreoffice_capability()
        components["officeToPdf"] = "available" if office["available"] else "conditional"
    except Exception:  # noqa: BLE001
        components["officeToPdf"] = "unavailable"

    return JSONResponse(
        status_code=200 if ready else 503,
        content={
            "status": "ready" if ready else "not-ready",
            "service": "apos-api",
            "version": API_VERSION,
            "components": components,
        },
        headers={"Cache-Control": "no-store"},
    )


@app.get("/api/dev/status")
def dev_status() -> dict:
    return devstatus.read_status()


@app.post("/api/dev/echo")
async def dev_echo(request: Request) -> JSONResponse:
    """Bounded JSON echo for the Developer Studio API Playground.

    This endpoint never executes input, accesses the filesystem or proxies to an
    external host. It exists only to exercise request/response handling locally.
    """

    content_length = request.headers.get("content-length")
    if content_length:
        try:
            if int(content_length) > 64 * 1024:
                return JSONResponse(
                    status_code=413,
                    content={"detail": {"code": "body-too-large", "message": "Echo bodies are limited to 64 KB."}},
                    headers={"Cache-Control": "no-store"},
                )
        except ValueError:
            return JSONResponse(
                status_code=400,
                content={"detail": {"code": "invalid-content-length", "message": "The request length is invalid."}},
                headers={"Cache-Control": "no-store"},
            )
    body = await request.body()
    if len(body) > 64 * 1024:
        return JSONResponse(
            status_code=413,
            content={"detail": {"code": "body-too-large", "message": "Echo bodies are limited to 64 KB."}},
            headers={"Cache-Control": "no-store"},
        )
    try:
        value = json.loads(body.decode("utf-8")) if body else None
    except (UnicodeDecodeError, json.JSONDecodeError):
        return JSONResponse(
            status_code=400,
            content={"detail": {"code": "invalid-json", "message": "The request body is not valid JSON."}},
            headers={"Cache-Control": "no-store"},
        )
    return JSONResponse(
        content={
            "status": "ok",
            "received": {
                "method": request.method,
                "path": request.url.path,
                "contentType": request.headers.get("content-type"),
                "bodyBytes": len(body),
                "json": value,
            },
        },
        headers={"Cache-Control": "no-store"},
    )


@app.get("/api/dev/projects")
def dev_projects() -> dict:
    status = devstatus.read_status()
    return {
        "generatedAt": status.get("generatedAt"),
        "statusFileFound": status.get("statusFileFound", False),
        "projects": status.get("projects", []),
    }


@app.get("/api/dev/logs/{process_id}")
def dev_logs(
    process_id: str,
    lines: int = Query(default=devstatus.DEFAULT_LOG_LINES, ge=1, le=devstatus.MAX_LOG_LINES),
) -> dict:
    payload = devstatus.tail_log(process_id, lines)
    if payload is None:
        raise HTTPException(
            status_code=404,
            detail="Unknown process id or no log file for that process.",
        )
    return payload
