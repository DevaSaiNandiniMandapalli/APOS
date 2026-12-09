"""Optional local secure-redaction endpoints.

The browser tool is the primary APOS path. These endpoints provide a bounded
local-service parity surface for API clients and tests. Both engines use full
page rasterization and rebuild an image-only PDF; no original PDF objects are
copied into the output. No external service is called.
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
import shutil
import tempfile
import time
from collections import defaultdict, deque
from pathlib import Path

from fastapi import APIRouter, File, Form, Request, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse, JSONResponse
from starlette.background import BackgroundTask

from app.conversion.config import (
    MAX_CONCURRENT_JOBS,
    MAX_PDF_BYTES,
    SERVICE_VERSION,
    conversion_temp_root,
)
from app.conversion.errors import ConversionError
from app.conversion.jobs import job_store
from app.conversion.validation import safe_filename, safe_output_stem, validate_pdf_file
from . import ops

logger = logging.getLogger("apos.redact")
router = APIRouter(prefix="/api/redact", tags=["redact"])
_semaphore = asyncio.Semaphore(MAX_CONCURRENT_JOBS)
_rate_lock = asyncio.Lock()
_rate_events: dict[str, deque[float]] = defaultdict(deque)
RATE_LIMIT_WINDOW = 60
RATE_LIMIT_JOBS = int(os.getenv("APOS_REDACT_RATE_JOBS", "20"))
MAX_TIMEOUT_SECONDS = 120


async def _rate_limit(request: Request) -> None:
    key = request.client.host if request.client else "local"
    now = time.monotonic()
    async with _rate_lock:
        events = _rate_events[key]
        while events and now - events[0] > RATE_LIMIT_WINDOW:
            events.popleft()
        if len(events) >= RATE_LIMIT_JOBS:
            raise ConversionError(
                "rate-limited",
                "Too many redaction operations. Wait a minute and try again.",
                status_code=429,
            )
        events.append(now)


async def _save_upload(upload: UploadFile, destination: Path) -> int:
    total = 0
    try:
        with destination.open("wb") as handle:
            while True:
                chunk = await upload.read(1024 * 1024)
                if not chunk:
                    break
                total += len(chunk)
                if total > MAX_PDF_BYTES:
                    raise ConversionError(
                        "file-too-large",
                        f"The uploaded file exceeds the {MAX_PDF_BYTES // (1024 * 1024)} MB limit.",
                        status_code=413,
                    )
                handle.write(chunk)
    finally:
        await upload.close()
    if total == 0:
        raise ConversionError("empty-file", "The uploaded file is empty.")
    return total


def _json_value(raw: str, label: str) -> object:
    try:
        return json.loads(raw or "[]")
    except json.JSONDecodeError as error:
        raise ConversionError(
            "invalid-options",
            f"The {label} options are invalid.",
        ) from error


def _validate_filename(upload: UploadFile) -> str:
    filename = safe_filename(upload.filename, "document.pdf")
    if Path(filename).suffix.lower() != ".pdf":
        raise ConversionError("unsupported-format", "Choose a .pdf file.")
    return filename


async def _run_bounded(callable_, *args):
    acquired = False
    try:
        await asyncio.wait_for(_semaphore.acquire(), timeout=10)
        acquired = True
        return await asyncio.wait_for(
            run_in_threadpool(callable_, *args),
            timeout=MAX_TIMEOUT_SECONDS,
        )
    except asyncio.TimeoutError as error:
        raise ConversionError(
            "operation-timeout",
            "The redaction operation exceeded the local service timeout.",
            status_code=504,
        ) from error
    finally:
        if acquired:
            _semaphore.release()


@router.get("/capabilities")
def capabilities() -> dict:
    return {
        "service": "apos-redact",
        "version": SERVICE_VERSION,
        "mode": "local-service",
        "limits": {
            "maxFileBytes": MAX_PDF_BYTES,
            "maxPages": ops.MAX_REDACT_PAGES,
            "maxRegions": ops.MAX_REDACT_REGIONS,
            "renderDpi": ops.RENDER_DPI,
            "timeoutSeconds": MAX_TIMEOUT_SECONDS,
        },
        "engines": [
            {
                "id": "secure-redact",
                "available": True,
                "engine": "PDFium render + Pillow + ReportLab + pypdf",
                "license": "BSD-3-Clause / Apache-2.0",
                "note": "Output is image-only; original text, forms, annotations, attachments and metadata are not copied.",
            }
        ],
        "browserOnly": [
            {
                "id": "redact-pdf-interactive-marking",
                "reason": "Interactive page thumbnails, text selection and area marking are browser-only.",
            }
        ],
    }


@router.post("/apply")
async def apply_redaction(
    request: Request,
    file: UploadFile = File(...),
    regions: str = Form("[]"),
    sanitizeMetadata: bool = Form(True),
):
    await _rate_limit(request)
    filename = _validate_filename(file)
    parsed_regions = _json_value(regions, "redaction region")
    if not isinstance(parsed_regions, list):
        raise ConversionError(
            "invalid-options",
            "Regions must be a JSON array.",
        )
    if not parsed_regions:
        raise ConversionError(
            "invalid-options",
            "Redaction requires at least one marked region.",
        )
    output_dir = Path(
        tempfile.mkdtemp(prefix="apos-redact-out-", dir=str(conversion_temp_root()))
    )
    output_name = f"{safe_output_stem(filename)}-redacted.pdf"
    output_path = output_dir / output_name
    created = False
    try:
        with tempfile.TemporaryDirectory(
            prefix="apos-redact-in-", dir=str(conversion_temp_root())
        ) as workdir:
            input_path = Path(workdir) / filename
            await _save_upload(file, input_path)
            validate_pdf_file(input_path)
            started = time.perf_counter()
            result = await _run_bounded(
                ops.redact_pdf,
                input_path,
                output_path,
                {
                    "regions": parsed_regions,
                    "sanitizeMetadata": sanitizeMetadata,
                },
                filename,
            )
            duration_ms = int((time.perf_counter() - started) * 1000)
        if not output_path.is_file() or output_path.stat().st_size == 0:
            raise ConversionError(
                "output-missing",
                "The redaction produced no output.",
                status_code=500,
            )
        job = job_store.create(output_dir, output_path, output_name, "application/pdf")
        created = True
        return JSONResponse(
            status_code=200,
            content={
                "jobId": job.job_id,
                "status": "completed",
                "mode": "local-service",
                "output": {
                    "name": output_name,
                    "mimeType": "application/pdf",
                    "size": job.size,
                },
                "downloadUrl": f"/api/redact/download/{job.job_id}/{job.token}",
                "expiresInSeconds": int(job.expires_at - time.time()),
                "durationMs": duration_ms,
                "summary": result.summary,
                "warnings": [
                    {"code": warning.code, "message": warning.message}
                    for warning in result.warnings
                ],
            },
            headers={"Cache-Control": "no-store"},
        )
    except ConversionError:
        raise
    except Exception as error:  # noqa: BLE001
        logger.exception("APOS redaction failed")
        raise ConversionError(
            "operation-failed",
            "The local redaction service could not process this document.",
            status_code=500,
        ) from error
    finally:
        if not created:
            shutil.rmtree(output_dir, ignore_errors=True)


@router.get("/download/{job_id}/{token}")
def download(job_id: str, token: str):
    job = job_store.resolve(job_id, token)
    if job is None:
        raise ConversionError(
            "download-expired",
            "This download link expired or was already used. Process the document again.",
            status_code=404,
        )
    if not job.output_path.is_file():
        job_store.consume(job_id)
        raise ConversionError(
            "download-missing",
            "The output is no longer available.",
            status_code=404,
        )
    return FileResponse(
        path=job.output_path,
        media_type=job.mime_type,
        filename=job.filename,
        headers={"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"},
        background=BackgroundTask(job_store.consume, job_id),
    )
