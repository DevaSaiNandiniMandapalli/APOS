"""Loopback-only PDF inspection endpoints."""

from __future__ import annotations

import asyncio
import time
from collections import defaultdict, deque
from pathlib import Path

from fastapi import APIRouter, File, Request, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse

from app.conversion.config import MAX_CONCURRENT_JOBS, MAX_PDF_BYTES, conversion_temp_root
from app.conversion.errors import ConversionError
from app.conversion.validation import safe_filename, validate_pdf_file
from .pdf_inspector import inspect_pdf

router = APIRouter(prefix="/api/inspect", tags=["inspect"])
_semaphore = asyncio.Semaphore(MAX_CONCURRENT_JOBS)
_rate_lock = asyncio.Lock()
_rate_events: dict[str, deque[float]] = defaultdict(deque)
_RATE_WINDOW = 60
_RATE_JOBS = 20


async def _rate_limit(request: Request) -> None:
    key = request.client.host if request.client else "local"
    now = time.monotonic()
    async with _rate_lock:
        events = _rate_events[key]
        while events and now - events[0] > _RATE_WINDOW:
            events.popleft()
        if len(events) >= _RATE_JOBS:
            raise ConversionError(
                "rate-limited",
                "Too many inspection requests. Wait a minute and try again.",
                status_code=429,
            )
        events.append(now)


async def _save_upload(upload: UploadFile, destination: Path) -> None:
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
                        f"The uploaded PDF exceeds the {MAX_PDF_BYTES // (1024 * 1024)} MB limit.",
                        status_code=413,
                    )
                handle.write(chunk)
    finally:
        await upload.close()
    if total == 0:
        raise ConversionError("empty-file", "The uploaded PDF is empty.")


@router.post("/pdf")
async def inspect_pdf_endpoint(
    request: Request,
    file: UploadFile = File(...),
):
    await _rate_limit(request)
    filename = safe_filename(file.filename, "document.pdf")
    if Path(filename).suffix.lower() != ".pdf":
        raise ConversionError("unsupported-format", "Choose a .pdf file to inspect.")
    acquired = False
    try:
        import tempfile

        with tempfile.TemporaryDirectory(
            prefix="apos-inspect-", dir=str(conversion_temp_root())
        ) as workdir:
            input_path = Path(workdir) / filename
            await _save_upload(file, input_path)
            validate_pdf_file(input_path)
            try:
                await asyncio.wait_for(_semaphore.acquire(), timeout=10)
                acquired = True
            except asyncio.TimeoutError as error:
                raise ConversionError(
                    "service-busy",
                    "The local inspection service is busy. Try again shortly.",
                    status_code=503,
                ) from error
            started = time.perf_counter()
            try:
                inspection, warnings = await asyncio.wait_for(
                    run_in_threadpool(inspect_pdf, input_path),
                    timeout=60,
                )
            except asyncio.TimeoutError as error:
                raise ConversionError(
                    "inspection-timeout",
                    "The PDF inspection exceeded the local timeout.",
                    status_code=504,
                ) from error
            duration_ms = int((time.perf_counter() - started) * 1000)
        return JSONResponse(
            content={
                "mode": "local-service",
                "inspection": inspection,
                "warnings": [
                    {"code": warning.code, "message": warning.message}
                    for warning in warnings
                ],
                "durationMs": duration_ms,
            },
            headers={"Cache-Control": "no-store"},
        )
    finally:
        if acquired:
            _semaphore.release()
