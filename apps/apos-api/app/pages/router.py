"""Local page-operation endpoints.

Optional API parity for the browser-local page tools. The UI does not require
these endpoints; they exist for local automation/tests and use the same bounded
temporary-job model as the other local services. No external service is called.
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
    MAX_PDF_PAGES,
    SERVICE_VERSION,
    conversion_temp_root,
)
from app.conversion.errors import ConversionError
from app.conversion.jobs import job_store
from app.conversion.validation import safe_filename, safe_output_stem, validate_pdf_file
from . import ops

logger = logging.getLogger("apos.pages")
router = APIRouter(prefix="/api/pages", tags=["pages"])
_semaphore = asyncio.Semaphore(MAX_CONCURRENT_JOBS)
_rate_lock = asyncio.Lock()
_rate_events: dict[str, deque[float]] = defaultdict(deque)
RATE_LIMIT_WINDOW = 60
RATE_LIMIT_JOBS = int(os.getenv("APOS_PAGES_RATE_JOBS", "20"))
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
                "Too many page operations. Wait a minute and try again.",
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
        return json.loads(raw or "{}")
    except json.JSONDecodeError as error:
        raise ConversionError(
            "invalid-options",
            f"The {label} options are invalid.",
        ) from error


async def _execute(
    *,
    request: Request,
    upload: UploadFile,
    options: dict,
    converter,
    suffix: str,
) -> JSONResponse:
    await _rate_limit(request)
    filename = safe_filename(upload.filename, "document.pdf")
    if Path(filename).suffix.lower() != ".pdf":
        raise ConversionError("unsupported-format", "Choose a .pdf file.")
    output_dir = Path(
        tempfile.mkdtemp(prefix="apos-pages-out-", dir=str(conversion_temp_root()))
    )
    output_name = f"{safe_output_stem(filename)}-{suffix}.pdf"
    output_path = output_dir / output_name
    created = False
    acquired = False
    try:
        with tempfile.TemporaryDirectory(
            prefix="apos-pages-in-", dir=str(conversion_temp_root())
        ) as workdir:
            input_path = Path(workdir) / filename
            await _save_upload(upload, input_path)
            validate_pdf_file(input_path)
            await asyncio.wait_for(_semaphore.acquire(), timeout=10)
            acquired = True
            started = time.perf_counter()
            try:
                result = await asyncio.wait_for(
                    run_in_threadpool(
                        converter, input_path, output_path, options, filename
                    ),
                    timeout=MAX_TIMEOUT_SECONDS,
                )
            except asyncio.TimeoutError as error:
                raise ConversionError(
                    "operation-timeout",
                    "The page operation exceeded the local service timeout.",
                    status_code=504,
                ) from error
            duration_ms = int((time.perf_counter() - started) * 1000)
        if not output_path.is_file() or output_path.stat().st_size == 0:
            raise ConversionError(
                "output-missing",
                "The page operation produced no output.",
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
                "downloadUrl": f"/api/pages/download/{job.job_id}/{job.token}",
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
        logger.exception("APOS page operation failed")
        raise ConversionError(
            "operation-failed",
            "The local page service could not process this document.",
            status_code=500,
        ) from error
    finally:
        if acquired:
            _semaphore.release()
        if not created:
            shutil.rmtree(output_dir, ignore_errors=True)


@router.get("/capabilities")
def capabilities() -> dict:
    return {
        "service": "apos-pages",
        "version": SERVICE_VERSION,
        "mode": "local-service",
        "limits": {
            "maxFileBytes": MAX_PDF_BYTES,
            "maxPages": MAX_PDF_PAGES,
            "maxOutputPages": ops.MAX_PAGE_OPS_OUTPUT,
            "maxDuplicateCopies": ops.MAX_DUPLICATE_COPIES,
            "maxBlankPages": ops.MAX_BLANK_PAGES,
            "timeoutSeconds": MAX_TIMEOUT_SECONDS,
        },
        "engines": [
            {
                "id": "delete-pages",
                "available": True,
                "engine": "pypdf",
                "license": "BSD-3-Clause",
            },
            {
                "id": "duplicate-pages",
                "available": True,
                "engine": "pypdf",
                "license": "BSD-3-Clause",
            },
            {
                "id": "add-blank-pages",
                "available": True,
                "engine": "pypdf",
                "license": "BSD-3-Clause",
            },
            {
                "id": "compress-pdf",
                "available": True,
                "engine": "pypdf structural compression",
                "license": "BSD-3-Clause",
                "note": "The browser tool also re-encodes safe JPEG images; this API fallback is structural-only.",
            },
        ],
    }


@router.post("/delete")
async def delete_pages(
    request: Request,
    file: UploadFile = File(...),
    pages: str = Form("[]"),
):
    value = _json_value(pages, "page")
    if not isinstance(value, list):
        raise ConversionError("invalid-options", "Pages must be a JSON array.")
    return await _execute(
        request=request,
        upload=file,
        options={"pages": value},
        converter=ops.delete_pages,
        suffix="pages-deleted",
    )


@router.post("/duplicate")
async def duplicate_pages(
    request: Request,
    file: UploadFile = File(...),
    pages: str = Form("[]"),
    copies: int = Form(1),
    placement: str = Form('{"mode":"after-each"}'),
):
    value = _json_value(pages, "page")
    if not isinstance(value, list):
        raise ConversionError("invalid-options", "Pages must be a JSON array.")
    options = {
        "pages": value,
        "copies": copies,
        "placement": _json_value(placement, "placement"),
    }
    return await _execute(
        request=request,
        upload=file,
        options=options,
        converter=ops.duplicate_pages,
        suffix="pages-duplicated",
    )


@router.post("/add-blank")
async def add_blank_pages(
    request: Request,
    file: UploadFile = File(...),
    count: int = Form(1),
    position: str = Form('{"mode":"end"}'),
    size: str = Form("A4"),
    orientation: str = Form("portrait"),
):
    options = {
        "count": count,
        "position": _json_value(position, "position"),
        "size": size,
        "orientation": orientation,
    }
    return await _execute(
        request=request,
        upload=file,
        options=options,
        converter=ops.add_blank_pages,
        suffix="blank-pages",
    )


@router.post("/compress")
async def compress_pdf(
    request: Request,
    file: UploadFile = File(...),
    mode: str = Form("balanced"),
):
    return await _execute(
        request=request,
        upload=file,
        options={"mode": mode},
        converter=ops.compress_pdf,
        suffix="compressed",
    )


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
