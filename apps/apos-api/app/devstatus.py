"""Read the local development process registry.

The launcher (`scripts/development/launcher.mjs`) is the single source of
truth. It writes `.apos/dev-status.json`; this module only reads it. Nothing
here starts, stops or guesses the state of a process.
"""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any

# apps/apos-api/app/devstatus.py -> repository root in development. The module
# is still imported in production even though /api/dev/* is disabled, so a
# container path that is not four levels deep must not crash startup.
_APP_FILE = Path(__file__).resolve()
if len(_APP_FILE.parents) > 3:
    ROOT = _APP_FILE.parents[3]
else:
    ROOT = Path(os.getenv("APOS_APP_ROOT", "/app"))
STATE_DIR = Path(os.getenv("APOS_STATE_DIR", str(ROOT / ".apos")))
STATUS_FILE = STATE_DIR / "dev-status.json"
LOG_DIR = STATE_DIR / "logs"

MAX_LOG_LINES = 1000
DEFAULT_LOG_LINES = 200


def _empty_status(reason: str) -> dict[str, Any]:
    return {
        "generatedAt": None,
        "apiVersion": "0.1.0",
        "statusFileFound": False,
        "launcherRunning": False,
        "reason": reason,
        "projects": [],
        "processes": [],
    }


def read_status() -> dict[str, Any]:
    if not STATUS_FILE.exists():
        return _empty_status(
            "No launcher registry yet. Run `npm run dev:all` to start the environment."
        )
    try:
        raw = STATUS_FILE.read_text(encoding="utf-8")
        data = json.loads(raw)
    except (OSError, json.JSONDecodeError) as error:
        return _empty_status(f"Could not read the launcher registry: {error}")

    if not isinstance(data, dict):
        return _empty_status("Launcher registry has an unexpected shape.")

    data.setdefault("apiVersion", "0.1.0")
    data["statusFileFound"] = True
    data.setdefault("projects", [])
    data.setdefault("processes", [])
    data.setdefault("launcherRunning", False)
    return data


def known_process_ids() -> set[str]:
    status = read_status()
    return {
        str(process.get("id"))
        for process in status.get("processes", [])
        if process.get("id")
    }


def _safe_log_path(process_id: str) -> Path | None:
    """Resolve a log file strictly inside .apos/logs."""
    if not process_id or "/" in process_id or "\\" in process_id or ".." in process_id:
        return None
    if process_id not in known_process_ids():
        return None

    candidate = (LOG_DIR / f"{process_id}.log").resolve()
    try:
        candidate.relative_to(LOG_DIR.resolve())
    except ValueError:
        return None
    if not candidate.is_file():
        return None
    return candidate


def tail_log(process_id: str, lines: int = DEFAULT_LOG_LINES) -> dict[str, Any] | None:
    path = _safe_log_path(process_id)
    if path is None:
        return None

    limit = max(1, min(int(lines), MAX_LOG_LINES))
    try:
        # Logs are small in development; read the tail without loading huge files.
        size = path.stat().st_size
        read_bytes = min(size, 512 * 1024)
        with path.open("rb") as handle:
            if size > read_bytes:
                handle.seek(size - read_bytes)
            chunk = handle.read().decode("utf-8", errors="replace")
    except OSError:
        return None

    collected = chunk.splitlines()[-limit:]
    return {
        "processId": process_id,
        "logFile": str(path.relative_to(ROOT)).replace(os.sep, "/"),
        "lines": collected,
    }
