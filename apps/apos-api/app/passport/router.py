"""Optional local Document Passport verification API.

The browser tool is the primary path. This endpoint exists for local API tests
and automation; it hashes the uploaded bytes, validates the passport schema and
returns a byte-identity result. It does not claim authorship or authenticity.
"""

from __future__ import annotations

import asyncio
import logging
import os
import tempfile
from collections import defaultdict, deque
from pathlib import Path
import time

from fastapi import APIRouter, File, Form, Request, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse

from app.conversion.config import (
    MAX_CONCURRENT_JOBS,
    MAX_PDF_BYTES,
    SERVICE_VERSION,
    conversion_temp_root,
)
from app.conversion.errors import ConversionError
from app.conversion.validation import safe_filename
from . import ops

logger = logging.getLogger("apos.passport")
router = APIRouter(prefix="/api/passport", tags=["passport"])
_semaphore = asyncio.Semaphore(MAX_CONCURRENT_JOBS)
_rate_lock = asyncio.Lock()
_rate_events: dict[str, deque[float]] = defaultdict(deque)
RATE_LIMIT_WINDOW = 60
RATE_LIMIT_JOBS = int(os.getenv("APOS_PASSPORT_RATE_JOBS", "30"))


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
                "Too many passport verifications. Wait a minute and try again.",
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
                        f"The uploaded document exceeds the {MAX_PDF_BYTES // (1024 * 1024)} MB limit.",
                        status_code=413,
                    )
                handle.write(chunk)
    finally:
        await upload.close()
    if total == 0:
        raise ConversionError("empty-file", "The uploaded document is empty.")
    return total


@router.get("/capabilities")
def capabilities() -> dict:
    return {
        "service": "apos-passport",
        "version": SERVICE_VERSION,
        "mode": "local-service",
        "limits": {
            "maxFileBytes": MAX_PDF_BYTES,
            "maxPassportJsonBytes": ops.MAX_PASSPORT_JSON_BYTES,
        },
        "verification": {
            "identity": "sha256",
            "authenticity": "not-evaluated",
            "signature": "not-present",
        },
        "browserOnly": [
            {
                "id": "document-passport",
                "reason": "Passport generation, JSON export/import and UI verification are browser-local.",
            }
        ],
        "notes": [
            "A matching hash proves byte identity only, not authorship or legal authenticity.",
            "No document content is logged or retained as an output.",
        ],
    }


@router.post("/verify")
async def verify_passport(
    request: Request,
    file: UploadFile = File(...),
    passport: str = Form("{}"),
):
    await _rate_limit(request)
    filename = safe_filename(file.filename, "document.bin")
    acquired = False
    try:
        with tempfile.TemporaryDirectory(
            prefix="apos-passport-in-", dir=str(conversion_temp_root())
        ) as workdir:
            input_path = Path(workdir) / filename
            await _save_upload(file, input_path)
            await asyncio.wait_for(_semaphore.acquire(), timeout=10)
            acquired = True
            result = await run_in_threadpool(ops.verify_document, input_path, passport)
        return JSONResponse(
            status_code=200,
            content={"mode": "local-service", "result": result},
            headers={"Cache-Control": "no-store"},
        )
    except ConversionError:
        raise
    except Exception as error:  # noqa: BLE001
        logger.exception("APOS passport verification failed")
        raise ConversionError(
            "operation-failed",
            "The local passport service could not verify this document.",
            status_code=500,
        ) from error
    finally:
        if acquired:
            _semaphore.release()
