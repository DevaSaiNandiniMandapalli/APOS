"""HTTP endpoints for the local APOS conversion service."""

from __future__ import annotations

import asyncio
import json
import logging
import shutil
import tempfile
import time
from collections import defaultdict, deque
from pathlib import Path

from fastapi import APIRouter, File, Form, Request, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel, ConfigDict, ValidationError
from starlette.background import BackgroundTask

from .config import (
    EXCEL_MIME,
    JOB_TIMEOUT_SECONDS,
    MAX_CONCURRENT_JOBS,
    MAX_OFFICE_BYTES,
    MAX_PDF_BYTES,
    MAX_PDF_PAGES,
    OFFICE_EXTENSIONS,
    PDF_EXTENSIONS,
    POWERPOINT_MIME,
    RATE_LIMIT_JOBS,
    RATE_LIMIT_WINDOW_SECONDS,
    SERVICE_VERSION,
    WORD_MIME,
    conversion_temp_root,
)
from .errors import ConversionError, ConversionResult
from .jobs import job_store
from .office_to_pdf import convert_office_to_pdf, libreoffice_capability
from .pdf_to_excel import convert_pdf_to_excel
from .pdf_to_powerpoint import convert_pdf_to_powerpoint
from .pdf_to_word import convert_pdf_to_word
from .excel_to_pdf import convert_excel_to_pdf
from .powerpoint_to_pdf import convert_powerpoint_to_pdf
from .word_to_pdf import convert_word_to_pdf
from .validation import (
    safe_filename,
    safe_output_stem,
    validate_office_file,
    validate_pdf_file,
)

logger = logging.getLogger("apos.conversion")

router = APIRouter(prefix="/api/convert", tags=["conversion"])
_semaphore = asyncio.Semaphore(MAX_CONCURRENT_JOBS)
_rate_lock = asyncio.Lock()
_rate_events: dict[str, deque[float]] = defaultdict(deque)


class WordOptions(BaseModel):
    model_config = ConfigDict(extra="forbid")
    mode: str = "flow"


class ExcelOptions(BaseModel):
    model_config = ConfigDict(extra="forbid")


class PowerPointOptions(BaseModel):
    model_config = ConfigDict(extra="forbid")
    mode: str = "editable"


class OfficeOptions(BaseModel):
    model_config = ConfigDict(extra="forbid")


class WordRenderOptions(BaseModel):
    model_config = ConfigDict(extra="forbid")
    include_images: bool = True
    include_tables: bool = True


class WorkbookRenderOptions(BaseModel):
    model_config = ConfigDict(extra="forbid")


class DeckRenderOptions(BaseModel):
    model_config = ConfigDict(extra="forbid")


def _parse_options(raw: str, model_type: type[BaseModel]) -> dict:
    try:
        payload = json.loads(raw or "{}")
        if not isinstance(payload, dict):
            raise ValueError("options must be an object")
        return model_type.model_validate(payload).model_dump()
    except (json.JSONDecodeError, ValueError, ValidationError) as error:
        raise ConversionError(
            "invalid-options",
            "The conversion options are invalid.",
            status_code=422,
        ) from error


async def _rate_limit(request: Request) -> None:
    key = request.client.host if request.client else "local"
    now = time.monotonic()
    async with _rate_lock:
        events = _rate_events[key]
        while events and now - events[0] > RATE_LIMIT_WINDOW_SECONDS:
            events.popleft()
        if len(events) >= RATE_LIMIT_JOBS:
            raise ConversionError(
                "rate-limited",
                "Too many conversion requests. Wait a minute and try again.",
                status_code=429,
            )
        events.append(now)


async def _save_upload(upload: UploadFile, destination: Path, max_bytes: int) -> int:
    total = 0
    try:
        with destination.open("wb") as handle:
            while True:
                chunk = await upload.read(1024 * 1024)
                if not chunk:
                    break
                total += len(chunk)
                if total > max_bytes:
                    raise ConversionError(
                        "file-too-large",
                        f"The uploaded file exceeds the {max_bytes // (1024 * 1024)} MB conversion limit.",
                        status_code=413,
                    )
                handle.write(chunk)
    finally:
        await upload.close()
    if total == 0:
        raise ConversionError("empty-file", "The uploaded file is empty.")
    return total


def _check_extension(filename: str, allowed: set[str], label: str) -> str:
    suffix = Path(filename).suffix.lower()
    if suffix not in allowed:
        raise ConversionError(
            "unsupported-format",
            f"{suffix or filename} is not supported for {label}.",
        )
    return suffix


async def _execute(
    *,
    request: Request,
    upload: UploadFile,
    options: dict,
    converter,
    allowed_extensions: set[str],
    output_suffix: str,
    mime_type: str,
    max_bytes: int,
    validate,
) -> JSONResponse:
    await _rate_limit(request)
    filename = safe_filename(upload.filename, f"document{next(iter(allowed_extensions))}")
    suffix = _check_extension(filename, allowed_extensions, converter.__name__)
    if Path(filename).suffix.lower() != suffix:
        filename = f"{safe_output_stem(filename)}{suffix}"

    output_dir = Path(
        tempfile.mkdtemp(prefix="apos-conv-out-", dir=str(conversion_temp_root()))
    )
    output_name = f"{safe_output_stem(filename)}-converted{output_suffix}"
    output_path = output_dir / output_name
    output_created = False
    acquired = False

    try:
        with tempfile.TemporaryDirectory(
            prefix="apos-conv-in-", dir=str(conversion_temp_root())
        ) as input_dir:
            input_path = Path(input_dir) / filename
            await _save_upload(upload, input_path, max_bytes)
            validate(input_path)

            try:
                await asyncio.wait_for(_semaphore.acquire(), timeout=10)
                acquired = True
            except asyncio.TimeoutError as error:
                raise ConversionError(
                    "service-busy",
                    "The local conversion service is busy. Try again shortly.",
                    status_code=503,
                ) from error
            started = time.perf_counter()
            try:
                result: ConversionResult = await asyncio.wait_for(
                    run_in_threadpool(
                        converter, input_path, output_path, options, filename
                    ),
                    timeout=JOB_TIMEOUT_SECONDS,
                )
            except asyncio.TimeoutError as error:
                raise ConversionError(
                    "conversion-timeout",
                    "The conversion exceeded the local service timeout.",
                    status_code=504,
                ) from error
            duration_ms = int((time.perf_counter() - started) * 1000)

        if not output_path.is_file() or output_path.stat().st_size == 0:
            raise ConversionError(
                "output-missing",
                "The conversion produced no usable output file.",
                status_code=500,
            )
        job = job_store.create(
            output_dir, output_path, output_name, mime_type
        )
        output_created = True
        return JSONResponse(
            status_code=200,
            content={
                "jobId": job.job_id,
                "status": "completed",
                "mode": "local-service",
                "output": {
                    "name": output_name,
                    "mimeType": mime_type,
                    "size": job.size,
                },
                "downloadUrl": f"/api/convert/download/{job.job_id}/{job.token}",
                "expiresInSeconds": int(job.expires_at - time.time()),
                "durationMs": duration_ms,
                "warnings": [
                    {"code": warning.code, "message": warning.message}
                    for warning in result.warnings
                ],
                "summary": result.summary,
                "engine": {
                    "id": converter.__name__,
                    "mode": "local-service",
                },
            },
            headers={"Cache-Control": "no-store"},
        )
    except ConversionError:
        raise
    except Exception as error:  # noqa: BLE001 - convert to a safe API error
        logger.exception("APOS conversion failed")
        raise ConversionError(
            "conversion-failed",
            "The local conversion service could not process this document.",
            status_code=500,
        ) from error
    finally:
        if acquired:
            _semaphore.release()
        if not output_created:
            shutil.rmtree(output_dir, ignore_errors=True)


@router.get("/capabilities")
def capabilities() -> dict:
    office = libreoffice_capability()
    return {
        "service": "apos-conversion",
        "version": SERVICE_VERSION,
        "mode": "local-service",
        "limits": {
            "maxFileBytes": MAX_PDF_BYTES,
            "maxPages": MAX_PDF_PAGES,
            "maxOfficeBytes": MAX_OFFICE_BYTES,
            "timeoutSeconds": JOB_TIMEOUT_SECONDS,
            "jobTtlSeconds": 600,
        },
        "engines": [
            {
                "id": "pdf-to-word",
                "name": "PDF to editable Word",
                "available": True,
                "mode": "local-service",
                "engine": "pypdf 7.1.1 + pdfplumber 0.11.11 + python-docx 1.2.0",
                "license": "BSD-3-Clause / MIT",
                "limitations": [
                    "Scanned PDFs require OCR.",
                    "Complex layouts are reconstructed approximately.",
                    "Output is genuinely editable DOCX, not page screenshots.",
                ],
            },
            {
                "id": "pdf-to-excel",
                "name": "PDF tables to Excel",
                "available": True,
                "mode": "local-service",
                "engine": "pdfplumber 0.11.11 + openpyxl 3.1.5",
                "license": "MIT",
                "limitations": [
                    "Best on ruled/digitally generated tables.",
                    "Merged cells may not be preserved exactly.",
                    "No tables produces a clear no-tables result, not an empty file.",
                ],
            },
            {
                "id": "pdf-to-powerpoint",
                "name": "PDF to editable PowerPoint",
                "available": True,
                "mode": "local-service",
                "engine": "pdfplumber 0.11.11 + python-pptx 1.0.2",
                "license": "MIT",
                "limitations": [
                    "Text and images are editable objects, not screenshots.",
                    "Positioning is approximate.",
                    "One slide size is used for the whole deck.",
                ],
            },
            {
                "id": "office-to-pdf",
                "name": "Office to PDF",
                "available": office["available"],
                "mode": "local-service",
                "engine": "LibreOffice headless (conditional)",
                "license": office["license"],
                "status": "conditional",
                "reason": office["reason"],
                "limitations": office["limitations"],
            },
            {
                "id": "word-to-pdf",
                "name": "Word to PDF (APOS content renderer)",
                "available": True,
                "mode": "local-service",
                "engine": "python-docx 1.2.0 + ReportLab 5.1.0",
                "license": "MIT / BSD-3-Clause",
                "limitations": [
                    "Content renderer, not Word-identical layout.",
                    "Headers, footers, text boxes, fields, tracked changes and advanced numbering are not fully preserved.",
                    "Output is validated by reopening it with pypdf.",
                ],
            },
            {
                "id": "excel-to-pdf",
                "name": "Excel to PDF (APOS spreadsheet renderer)",
                "available": True,
                "mode": "local-service",
                "engine": "openpyxl 3.1.5 + ReportLab 5.1.0",
                "license": "MIT / BSD-3-Clause",
                "limitations": [
                    "Formulas are not recalculated; cached values or formula text are shown.",
                    "Charts, pivot visuals, macros and full Excel print layout are not preserved.",
                    "Output is validated by reopening it with pypdf.",
                ],
            },
            {
                "id": "powerpoint-to-pdf",
                "name": "PowerPoint to PDF (APOS slide renderer)",
                "available": True,
                "mode": "local-service",
                "engine": "python-pptx 1.0.2 + ReportLab 5.1.0",
                "license": "MIT / BSD-3-Clause",
                "limitations": [
                    "Text, pictures and simple tables are rendered at slide aspect ratio.",
                    "Animations, transitions, SmartArt, charts, media and speaker notes are not preserved.",
                    "Output is validated by reopening it with pypdf.",
                ],
            },
        ],
        "office": office,
    }


@router.post("/pdf-to-word")
async def pdf_to_word(
    request: Request,
    file: UploadFile = File(...),
    options: str = Form("{}"),
):
    return await _execute(
        request=request,
        upload=file,
        options=_parse_options(options, WordOptions),
        converter=convert_pdf_to_word,
        allowed_extensions=PDF_EXTENSIONS,
        output_suffix=".docx",
        mime_type=WORD_MIME,
        max_bytes=MAX_PDF_BYTES,
        validate=validate_pdf_file,
    )


@router.post("/pdf-to-excel")
async def pdf_to_excel(
    request: Request,
    file: UploadFile = File(...),
    options: str = Form("{}"),
):
    return await _execute(
        request=request,
        upload=file,
        options=_parse_options(options, ExcelOptions),
        converter=convert_pdf_to_excel,
        allowed_extensions=PDF_EXTENSIONS,
        output_suffix=".xlsx",
        mime_type=EXCEL_MIME,
        max_bytes=MAX_PDF_BYTES,
        validate=validate_pdf_file,
    )


@router.post("/pdf-to-powerpoint")
async def pdf_to_powerpoint(
    request: Request,
    file: UploadFile = File(...),
    options: str = Form("{}"),
):
    return await _execute(
        request=request,
        upload=file,
        options=_parse_options(options, PowerPointOptions),
        converter=convert_pdf_to_powerpoint,
        allowed_extensions=PDF_EXTENSIONS,
        output_suffix=".pptx",
        mime_type=POWERPOINT_MIME,
        max_bytes=MAX_PDF_BYTES,
        validate=validate_pdf_file,
    )


@router.post("/office-to-pdf")
async def office_to_pdf(
    request: Request,
    file: UploadFile = File(...),
    options: str = Form("{}"),
):
    return await _execute(
        request=request,
        upload=file,
        options=_parse_options(options, OfficeOptions),
        converter=convert_office_to_pdf,
        allowed_extensions=OFFICE_EXTENSIONS,
        output_suffix=".pdf",
        mime_type="application/pdf",
        max_bytes=MAX_OFFICE_BYTES,
        validate=lambda path: validate_office_file(path, path.suffix.lower()),
    )


@router.post("/word-to-pdf")
async def word_to_pdf(
    request: Request,
    file: UploadFile = File(...),
    options: str = Form("{}"),
):
    return await _execute(
        request=request,
        upload=file,
        options=_parse_options(options, WordRenderOptions),
        converter=convert_word_to_pdf,
        allowed_extensions={".docx"},
        output_suffix="-document.pdf",
        mime_type="application/pdf",
        max_bytes=MAX_OFFICE_BYTES,
        validate=lambda path: validate_office_file(path, ".docx"),
    )


@router.post("/excel-to-pdf")
async def excel_to_pdf(
    request: Request,
    file: UploadFile = File(...),
    options: str = Form("{}"),
):
    return await _execute(
        request=request,
        upload=file,
        options=_parse_options(options, WorkbookRenderOptions),
        converter=convert_excel_to_pdf,
        allowed_extensions={".xlsx"},
        output_suffix="-workbook.pdf",
        mime_type="application/pdf",
        max_bytes=MAX_OFFICE_BYTES,
        validate=lambda path: validate_office_file(path, ".xlsx"),
    )


@router.post("/powerpoint-to-pdf")
async def powerpoint_to_pdf(
    request: Request,
    file: UploadFile = File(...),
    options: str = Form("{}"),
):
    return await _execute(
        request=request,
        upload=file,
        options=_parse_options(options, DeckRenderOptions),
        converter=convert_powerpoint_to_pdf,
        allowed_extensions={".pptx"},
        output_suffix="-slides.pdf",
        mime_type="application/pdf",
        max_bytes=MAX_OFFICE_BYTES,
        validate=lambda path: validate_office_file(path, ".pptx"),
    )


@router.get("/download/{job_id}/{token}")
def download(job_id: str, token: str):
    job = job_store.resolve(job_id, token)
    if job is None:
        raise ConversionError(
            "download-expired",
            "This download link has expired or was already used. Convert the file again.",
            status_code=404,
        )
    if not job.output_path.is_file():
        job_store.consume(job_id)
        raise ConversionError(
            "download-missing",
            "The converted file is no longer available.",
            status_code=404,
        )
    return FileResponse(
        path=job.output_path,
        media_type=job.mime_type,
        filename=job.filename,
        headers={
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
        },
        background=BackgroundTask(job_store.consume, job_id),
    )


@router.get("/status")
def status() -> dict:
    job_store.cleanup_expired()
    return {"status": "ok", "jobs": job_store.count(), "mode": "local-service"}
