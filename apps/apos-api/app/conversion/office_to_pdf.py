"""Conditional Office to PDF adapter.

LibreOffice is not bundled, not enabled automatically and not claimed as
available. The adapter only runs when all of the following are true:

1. ``soffice`` is installed on the machine;
2. the operator explicitly set ``APOS_ENABLE_LIBREOFFICE=1``;
3. the Office/OpenDocument file passes container signature validation.

Until then the endpoint returns a clear ``engine-unavailable`` capability error.
No online conversion service is used as a fallback.
"""

from __future__ import annotations

import os
import shutil
import subprocess
import tempfile
from pathlib import Path

from pypdf import PdfReader

from .config import OFFICE_EXTENSIONS, OFFICE_TIMEOUT_SECONDS
from .errors import ConversionError, ConversionResult, ConversionWarning
from .validation import validate_office_file

_LINUX_NAMES = ("soffice", "libreoffice")
_WINDOWS_PATHS = (
    Path(r"C:\Program Files\LibreOffice\program\soffice.exe"),
    Path(r"C:\Program Files (x86)\LibreOffice\program\soffice.exe"),
)
_MAC_PATHS = (Path("/Applications/LibreOffice.app/Contents/MacOS/soffice"),)


def find_soffice() -> Path | None:
    configured = os.getenv("APOS_LIBREOFFICE_PATH")
    if configured:
        candidate = Path(configured)
        if candidate.is_file():
            return candidate
    for name in _LINUX_NAMES:
        found = shutil.which(name)
        if found:
            return Path(found)
    candidates = [*_WINDOWS_PATHS, *_MAC_PATHS]
    for candidate in candidates:
        if candidate.is_file():
            return candidate
    return None


def libreoffice_capability() -> dict:
    executable = find_soffice()
    enabled = os.getenv("APOS_ENABLE_LIBREOFFICE", "").strip() == "1"
    if executable is None:
        reason = (
            "LibreOffice (soffice) was not found on this machine. Office to PDF "
            "is conditional and cannot run until LibreOffice is installed."
        )
    elif not enabled:
        reason = (
            "LibreOffice was detected, but the adapter is disabled. Set "
            "APOS_ENABLE_LIBREOFFICE=1 only after licensing, deployment and "
            "DOCX/XLSX/PPTX conversion tests are approved."
        )
    else:
        reason = (
            "LibreOffice is detected and explicitly enabled. The adapter still "
            "requires local conversion tests before APOS marks this tool available."
        )
    return {
        "id": "libreoffice",
        "name": "LibreOffice headless",
        "available": bool(executable is not None and enabled),
        "detected": executable is not None,
        "enabled": enabled,
        "reason": None if executable is not None and enabled else reason,
        "mode": "local-service",
        "license": "MPL-2.0 (LibreOffice); reviewed before enablement",
        "formats": sorted(extension.lstrip(".").upper() for extension in OFFICE_EXTENSIONS),
        "limitations": [
            "Not bundled with APOS.",
            "Disabled unless APOS_ENABLE_LIBREOFFICE=1 is set.",
            "High-fidelity pagination depends on fonts installed on this machine.",
            "Office to PDF is not marked Available until DOCX, XLSX and PPTX tests pass.",
        ],
    }


def _run_soffice(command: list[str], profile_dir: Path) -> None:
    env = os.environ.copy()
    env["HOME"] = str(profile_dir)
    env["TMPDIR"] = str(profile_dir)
    env.pop("PYTHONPATH", None)
    creation_flags = 0x08000000 if os.name == "nt" else 0  # CREATE_NO_WINDOW
    process = subprocess.Popen(
        command,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        encoding="utf-8",
        errors="replace",
        env=env,
        creationflags=creation_flags,
    )
    try:
        process.communicate(timeout=OFFICE_TIMEOUT_SECONDS)
    except subprocess.TimeoutExpired as error:
        if os.name == "nt":
            subprocess.run(
                ["taskkill", "/F", "/T", "/PID", str(process.pid)],
                capture_output=True,
                check=False,
                creationflags=creation_flags,
            )
        else:
            process.kill()
        process.communicate()
        raise ConversionError(
            "conversion-timeout",
            "LibreOffice did not finish within the conversion timeout.",
            status_code=504,
        ) from error
    if process.returncode != 0:
        raise ConversionError(
            "conversion-failed",
            "LibreOffice could not convert this document. The source file may be damaged or use an unsupported feature.",
            status_code=422,
        )


def convert_office_to_pdf(
    input_path: Path,
    output_path: Path,
    options: dict,
    original_name: str,
) -> ConversionResult:
    capability = libreoffice_capability()
    if not capability["available"]:
        raise ConversionError(
            "engine-unavailable",
            capability["reason"] or "The Office conversion engine is unavailable.",
            status_code=503,
        )

    extension = input_path.suffix.lower()
    validate_office_file(input_path, extension)

    executable = find_soffice()
    if executable is None:  # defensive: capability checked above
        raise ConversionError(
            "engine-unavailable",
            "LibreOffice is no longer available.",
            status_code=503,
        )

    with tempfile.TemporaryDirectory(prefix="libreoffice-profile-") as profile:
        profile_dir = Path(profile)
        profile_uri = profile_dir.resolve().as_uri()
        output_dir = output_path.parent
        command = [
            str(executable),
            "--headless",
            "--norestore",
            "--invisible",
            "--nodefault",
            "--nolockcheck",
            "--nologo",
            f"-env:UserInstallation={profile_uri}",
            "--convert-to",
            "pdf",
            "--outdir",
            str(output_dir),
            str(input_path),
        ]
        _run_soffice(command, profile_dir)

    candidates = sorted(output_dir.glob("*.pdf"), key=lambda item: item.stat().st_mtime)
    if not candidates:
        raise ConversionError(
            "output-missing",
            "LibreOffice reported success but produced no PDF.",
            status_code=500,
        )
    produced = candidates[-1]
    if produced.resolve() != output_path.resolve():
        if output_path.exists():
            output_path.unlink()
        produced.replace(output_path)

    try:
        reader = PdfReader(str(output_path))
        if reader.is_encrypted or len(reader.pages) == 0:
            raise ValueError("empty or encrypted")
        page_count = len(reader.pages)
    except Exception as error:  # noqa: BLE001
        raise ConversionError(
            "output-invalid",
            "The converted PDF could not be validated.",
            status_code=500,
        ) from error

    warnings = [
        ConversionWarning(
            "libreoffice-fidelity",
            "Pagination and font rendering depend on the LibreOffice version and fonts installed on this machine.",
        )
    ]
    return ConversionResult(
        summary={
            "converter": "office-to-pdf",
            "engine": "LibreOffice headless",
            "pagesGenerated": page_count,
            "sourceFormat": extension.lstrip(".").upper(),
        },
        warnings=warnings,
    )
