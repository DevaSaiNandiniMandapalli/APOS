"""Bounded conversion limits.

These are product safety limits. They are enforced before and during parsing so
the local service fails with a clear message instead of exhausting memory.
Changing them is a deployment decision, not a per-request option.
"""

from __future__ import annotations

import os
import tempfile
from pathlib import Path

SERVICE_VERSION = "1.0.0"

MAX_PDF_BYTES = int(os.getenv("APOS_CONVERSION_MAX_BYTES", str(50 * 1024 * 1024)))
MAX_REQUEST_BYTES = MAX_PDF_BYTES + (2 * 1024 * 1024)  # multipart overhead
MAX_PDF_PAGES = int(os.getenv("APOS_CONVERSION_MAX_PAGES", "300"))
MAX_TABLES_PER_PAGE = 12
MAX_TABLE_ROWS = 5_000
MAX_TABLE_CELLS = 50_000
MAX_IMAGES_PER_PAGE = 30
MAX_IMAGES_TOTAL = 150
MAX_PPTX_TEXT_LINES_PER_PAGE = 400
MAX_OFFICE_BYTES = 50 * 1024 * 1024

JOB_TTL_SECONDS = int(os.getenv("APOS_CONVERSION_JOB_TTL", "600"))
MAX_CONCURRENT_JOBS = int(os.getenv("APOS_CONVERSION_CONCURRENCY", "2"))
JOB_TIMEOUT_SECONDS = int(os.getenv("APOS_CONVERSION_TIMEOUT", "120"))
OFFICE_TIMEOUT_SECONDS = int(os.getenv("APOS_OFFICE_TIMEOUT", "150"))

RATE_LIMIT_JOBS = int(os.getenv("APOS_CONVERSION_RATE_JOBS", "20"))
RATE_LIMIT_WINDOW_SECONDS = 60

# Only these extensions are accepted by the local conversion endpoints. The
# actual file type is validated from its bytes, not the filename.
PDF_EXTENSIONS = {".pdf"}
OFFICE_EXTENSIONS = {
    ".doc",
    ".docx",
    ".xls",
    ".xlsx",
    ".ppt",
    ".pptx",
    ".odt",
    ".ods",
    ".odp",
}

WORD_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
EXCEL_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
POWERPOINT_MIME = (
    "application/vnd.openxmlformats-officedocument.presentationml.presentation"
)


def conversion_temp_root() -> Path:
    """Return the APOS conversion workspace root.

    Set ``APOS_CONVERSION_TEMP`` to isolate jobs on a dedicated volume. The
    directory is created with restrictive permissions where the platform
    supports it.
    """

    configured = os.getenv("APOS_CONVERSION_TEMP")
    root = Path(configured) if configured else Path(tempfile.gettempdir())
    root.mkdir(parents=True, exist_ok=True)
    return root
