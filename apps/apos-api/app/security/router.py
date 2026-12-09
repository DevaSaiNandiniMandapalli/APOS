"""Local security service endpoints.

Loopback-only, bounded, rate-limited and temporary. No passwords/private keys
are logged, stored in a database or returned in URLs/responses.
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
from . import pdf_ops
from .signing import inspect_pkcs12, sign_pdf, verify_signatures

logger = logging.getLogger("apos.security")
router = APIRouter(prefix="/api/security", tags=["security"])
_semaphore = asyncio.Semaphore(MAX_CONCURRENT_JOBS)
_rate_lock = asyncio.Lock()
_rate_events: dict[str, deque[float]] = defaultdict(deque)
MAX_CERTIFICATE_BYTES = 10 * 1024 * 1024
RATE_LIMIT_WINDOW = 60
RATE_LIMIT_JOBS = int(os.getenv("APOS_SECURITY_RATE_JOBS", "20"))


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
                "Too many security operations. Wait a minute and try again.",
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
                        f"The uploaded file exceeds the {max_bytes // (1024 * 1024)} MB limit.",
                        status_code=413,
                    )
                handle.write(chunk)
    finally:
        await upload.close()
    if total == 0:
        raise ConversionError("empty-file", "The uploaded file is empty.")
    return total


def _parse_options(raw: str) -> dict:
    try:
        value = json.loads(raw or "{}")
    except json.JSONDecodeError as error:
        raise ConversionError("invalid-options", "The operation options are invalid.") from error
    if not isinstance(value, dict):
        raise ConversionError("invalid-options", "The operation options must be an object.")
    return value


def _validate_certificate_container(path: Path) -> None:
    try:
        head = path.read_bytes()[:16]
    except OSError as error:
        raise ConversionError("invalid-certificate", "The certificate file could not be read.") from error
    if not head or head[0] != 0x30:
        raise ConversionError(
            "invalid-certificate",
            "The certificate is not a DER-encoded PKCS#12/PFX file.",
        )


async def _run_pdf_operation(
    *,
    request: Request,
    upload: UploadFile,
    options: dict,
    converter,
    suffix: str,
    mime_type: str,
) -> JSONResponse:
    await _rate_limit(request)
    filename = safe_filename(upload.filename, "document.pdf")
    if Path(filename).suffix.lower() != ".pdf":
        raise ConversionError("unsupported-format", "Choose a .pdf file.")
    output_dir = Path(tempfile.mkdtemp(prefix="apos-sec-out-", dir=str(conversion_temp_root())))
    output_name = f"{safe_output_stem(filename)}-{suffix}.pdf"
    output_path = output_dir / output_name
    created = False
    acquired = False
    try:
        with tempfile.TemporaryDirectory(prefix="apos-sec-in-", dir=str(conversion_temp_root())) as workdir:
            input_path = Path(workdir) / filename
            await _save_upload(upload, input_path, MAX_PDF_BYTES)
            validate_pdf_file(input_path)
            await asyncio.wait_for(_semaphore.acquire(), timeout=10)
            acquired = True
            started = time.perf_counter()
            try:
                result = await asyncio.wait_for(
                    run_in_threadpool(
                        converter, input_path, output_path, options, filename
                    ),
                    timeout=120,
                )
            except asyncio.TimeoutError as error:
                raise ConversionError(
                    "operation-timeout",
                    "The security operation exceeded the local service timeout.",
                    status_code=504,
                ) from error
            duration_ms = int((time.perf_counter() - started) * 1000)
        if not output_path.is_file() or output_path.stat().st_size == 0:
            raise ConversionError("output-missing", "The operation produced no output.", status_code=500)
        job = job_store.create(output_dir, output_path, output_name, mime_type)
        created = True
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
                "downloadUrl": f"/api/security/download/{job.job_id}/{job.token}",
                "expiresInSeconds": int(job.expires_at - time.time()),
                "durationMs": duration_ms,
                "warnings": [
                    {"code": warning.code, "message": warning.message}
                    for warning in result.warnings
                ],
                "summary": result.summary,
            },
            headers={"Cache-Control": "no-store"},
        )
    except ConversionError:
        raise
    except Exception as error:  # noqa: BLE001
        logger.exception("APOS security operation failed")
        raise ConversionError(
            "operation-failed",
            "The local security service could not process this document.",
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
        "service": "apos-security",
        "version": SERVICE_VERSION,
        "mode": "local-service",
        "limits": {
            "maxFileBytes": MAX_PDF_BYTES,
            "maxPages": MAX_PDF_PAGES,
            "maxCertificateBytes": MAX_CERTIFICATE_BYTES,
            "timeoutSeconds": 120,
        },
        "engines": [
            {
                "id": "protect-pdf",
                "available": True,
                "engine": "pypdf 7.1.1 AES-256 (AESV3/R6)",
                "license": "BSD-3-Clause",
            },
            {
                "id": "unlock-pdf",
                "available": True,
                "engine": "pypdf 7.1.1",
                "license": "BSD-3-Clause",
            },
            {
                "id": "repair-pdf",
                "available": True,
                "engine": "pypdf 7.1.1 structural rewrite",
                "license": "BSD-3-Clause",
                "limitations": [
                    "Rebuilds cross-reference/object structure; it does not reconstruct missing content.",
                ],
            },
            {
                "id": "optimize-pdf",
                "available": True,
                "engine": "pypdf 7.1.1 lossless stream compression",
                "license": "BSD-3-Clause",
                "profiles": ["lossless", "compact"],
                "lossyEnabled": False,
            },
            {
                "id": "flatten-pdf",
                "available": True,
                "engine": "pypdf 7.1.1 AcroForm widget flattening",
                "license": "BSD-3-Clause",
                "modes": ["forms"],
                "annotationFlattening": False,
                "rasterization": False,
            },
            {
                "id": "sign-pdf",
                "available": True,
                "engine": "pyHanko 0.38.2 + cryptography 50.0.2",
                "license": "MIT / Apache-2.0 OR BSD-3-Clause",
                "certificate": "PKCS#12/PFX",
                "cryptographic": True,
            },
        ],
        "notes": [
            "No password or private key is logged or persisted.",
            "Signing keys are kept only in the temporary job workspace and deleted after processing.",
            "PDF permission flags are advisory and not enforced by every viewer.",
        ],
    }


@router.post("/protect")
async def protect(request: Request, file: UploadFile = File(...), options: str = Form("{}")):
    return await _run_pdf_operation(
        request=request,
        upload=file,
        options=_parse_options(options),
        converter=pdf_ops.protect_pdf,
        suffix="protected",
        mime_type="application/pdf",
    )


@router.post("/unlock")
async def unlock(request: Request, file: UploadFile = File(...), options: str = Form("{}")):
    return await _run_pdf_operation(
        request=request,
        upload=file,
        options=_parse_options(options),
        converter=pdf_ops.unlock_pdf,
        suffix="unlocked",
        mime_type="application/pdf",
    )


@router.post("/repair")
async def repair(request: Request, file: UploadFile = File(...), options: str = Form("{}")):
    return await _run_pdf_operation(
        request=request,
        upload=file,
        options=_parse_options(options),
        converter=pdf_ops.repair_pdf,
        suffix="repaired",
        mime_type="application/pdf",
    )


@router.post("/optimize")
async def optimize(request: Request, file: UploadFile = File(...), options: str = Form("{}")):
    return await _run_pdf_operation(
        request=request,
        upload=file,
        options=_parse_options(options),
        converter=pdf_ops.optimize_pdf,
        suffix="optimized",
        mime_type="application/pdf",
    )


@router.post("/flatten")
async def flatten(request: Request, file: UploadFile = File(...), options: str = Form("{}")):
    return await _run_pdf_operation(
        request=request,
        upload=file,
        options=_parse_options(options),
        converter=pdf_ops.flatten_pdf_forms,
        suffix="flattened",
        mime_type="application/pdf",
    )


async def _read_certificate(certificate: UploadFile) -> tuple[tempfile.TemporaryDirectory, Path]:
    workdir = tempfile.TemporaryDirectory(prefix="apos-cert-", dir=str(conversion_temp_root()))
    name = safe_filename(certificate.filename, "certificate.pfx")
    suffix = Path(name).suffix.lower()
    if suffix not in {".pfx", ".p12", ".pkcs12"}:
        workdir.cleanup()
        raise ConversionError(
            "unsupported-format",
            "Choose a .pfx, .p12 or .pkcs12 certificate.",
        )
    path = Path(workdir.name) / name
    try:
        await _save_upload(certificate, path, MAX_CERTIFICATE_BYTES)
        _validate_certificate_container(path)
    except Exception:
        workdir.cleanup()
        raise
    return workdir, path


@router.post("/certificate-info")
async def certificate_info(
    request: Request,
    certificate: UploadFile = File(...),
    options: str = Form("{}"),
):
    await _rate_limit(request)
    _ = _parse_options(options)  # Validate JSON shape without echoing secrets.
    workdir, path = await _read_certificate(certificate)
    try:
        data = _parse_options(options)
        summary = inspect_pkcs12(path, str(data.get("certificate_password") or ""))
        return JSONResponse(content={"certificate": summary}, headers={"Cache-Control": "no-store"})
    finally:
        workdir.cleanup()


@router.post("/sign")
async def sign(
    request: Request,
    file: UploadFile = File(...),
    certificate: UploadFile = File(...),
    options: str = Form("{}"),
):
    await _rate_limit(request)
    filename = safe_filename(file.filename, "document.pdf")
    if Path(filename).suffix.lower() != ".pdf":
        raise ConversionError("unsupported-format", "Choose a .pdf file.")
    certificate_workdir, certificate_path = await _read_certificate(certificate)
    output_dir = Path(tempfile.mkdtemp(prefix="apos-sec-out-", dir=str(conversion_temp_root())))
    output_name = f"{safe_output_stem(filename)}-signed.pdf"
    output_path = output_dir / output_name
    created = False
    acquired = False
    try:
        with tempfile.TemporaryDirectory(prefix="apos-sec-in-", dir=str(conversion_temp_root())) as workdir:
            input_path = Path(workdir) / filename
            await _save_upload(file, input_path, MAX_PDF_BYTES)
            validate_pdf_file(input_path)
            await asyncio.wait_for(_semaphore.acquire(), timeout=10)
            acquired = True
            started = time.perf_counter()
            try:
                result = await asyncio.wait_for(
                    run_in_threadpool(
                        sign_pdf,
                        input_path,
                        output_path,
                        certificate_path,
                        _parse_options(options),
                        filename,
                    ),
                    timeout=120,
                )
            except asyncio.TimeoutError as error:
                raise ConversionError(
                    "operation-timeout",
                    "Signing exceeded the local service timeout.",
                    status_code=504,
                ) from error
            duration_ms = int((time.perf_counter() - started) * 1000)
        if not output_path.is_file() or output_path.stat().st_size == 0:
            raise ConversionError("output-missing", "Signing produced no output.", status_code=500)
        job = job_store.create(output_dir, output_path, output_name, "application/pdf")
        created = True
        return JSONResponse(
            status_code=200,
            content={
                "jobId": job.job_id,
                "status": "completed",
                "mode": "local-service",
                "output": {"name": output_name, "mimeType": "application/pdf", "size": job.size},
                "downloadUrl": f"/api/security/download/{job.job_id}/{job.token}",
                "expiresInSeconds": int(job.expires_at - time.time()),
                "durationMs": duration_ms,
                "warnings": [
                    {"code": warning.code, "message": warning.message}
                    for warning in result.warnings
                ],
                "summary": result.summary,
            },
            headers={"Cache-Control": "no-store"},
        )
    except ConversionError:
        raise
    except Exception as error:  # noqa: BLE001
        logger.exception("APOS signing failed")
        raise ConversionError(
            "signing-failed",
            "The local signing service could not sign this document.",
            status_code=500,
        ) from error
    finally:
        certificate_workdir.cleanup()
        if acquired:
            _semaphore.release()
        if not created:
            shutil.rmtree(output_dir, ignore_errors=True)


@router.post("/verify-signature")
async def verify_signature(request: Request, file: UploadFile = File(...)):
    await _rate_limit(request)
    filename = safe_filename(file.filename, "signed.pdf")
    if Path(filename).suffix.lower() != ".pdf":
        raise ConversionError("unsupported-format", "Choose a .pdf file.")
    with tempfile.TemporaryDirectory(prefix="apos-sec-in-", dir=str(conversion_temp_root())) as workdir:
        input_path = Path(workdir) / filename
        await _save_upload(file, input_path, MAX_PDF_BYTES)
        validate_pdf_file(input_path)
        payload = await run_in_threadpool(verify_signatures, input_path)
        return JSONResponse(content=payload, headers={"Cache-Control": "no-store"})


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
        raise ConversionError("download-missing", "The output is no longer available.", status_code=404)
    return FileResponse(
        path=job.output_path,
        media_type=job.mime_type,
        filename=job.filename,
        headers={"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"},
        background=BackgroundTask(job_store.consume, job_id),
    )
