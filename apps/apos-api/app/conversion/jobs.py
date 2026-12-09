"""Short-lived, in-memory conversion job registry.

No database and no Redis. A job is a temporary output directory plus an
unguessable download token. Outputs are deleted after the first successful
download or when the TTL expires. The registry is process-local, so the local
service must run with one worker (the documented development configuration).
"""

from __future__ import annotations

import hmac
import secrets
import shutil
import threading
import time
import uuid
from dataclasses import dataclass
from pathlib import Path

from .config import JOB_TTL_SECONDS


@dataclass(slots=True)
class ConversionJob:
    job_id: str
    token: str
    directory: Path
    output_path: Path
    filename: str
    mime_type: str
    size: int
    created_at: float
    expires_at: float


class JobStore:
    def __init__(self) -> None:
        self._jobs: dict[str, ConversionJob] = {}
        self._lock = threading.Lock()

    def create(
        self,
        directory: Path,
        output_path: Path,
        filename: str,
        mime_type: str,
    ) -> ConversionJob:
        self.cleanup_expired()
        job_id = uuid.uuid4().hex
        token = secrets.token_urlsafe(32)
        now = time.time()
        job = ConversionJob(
            job_id=job_id,
            token=token,
            directory=directory,
            output_path=output_path,
            filename=filename,
            mime_type=mime_type,
            size=output_path.stat().st_size,
            created_at=now,
            expires_at=now + JOB_TTL_SECONDS,
        )
        with self._lock:
            self._jobs[job_id] = job
        return job

    def resolve(self, job_id: str, token: str) -> ConversionJob | None:
        self.cleanup_expired()
        with self._lock:
            job = self._jobs.get(job_id)
        if job is None:
            return None
        if not hmac.compare_digest(job.token, token):
            return None
        if job.expires_at < time.time():
            self.consume(job_id)
            return None
        return job

    def consume(self, job_id: str) -> None:
        with self._lock:
            job = self._jobs.pop(job_id, None)
        if job is not None:
            shutil.rmtree(job.directory, ignore_errors=True)

    def cleanup_expired(self) -> None:
        now = time.time()
        with self._lock:
            expired = [
                job_id
                for job_id, job in self._jobs.items()
                if job.expires_at < now
            ]
        for job_id in expired:
            self.consume(job_id)

    def count(self) -> int:
        with self._lock:
            return len(self._jobs)

    def cleanup_orphan_directories(
        self, root: Path, older_than_seconds: int = 3600
    ) -> int:
        """Remove abandoned output directories left by a previous process.

        The job registry is in-memory and resets when the API restarts. Without
        this sweep, output directories created before the restart could remain
        in the OS temp directory forever. Active jobs in this process are
        preserved, and recent directories are left alone to avoid racing a job
        that is still being created.
        """

        active = {job.directory.resolve() for job in self._jobs.values()}
        cutoff = time.time() - max(0, older_than_seconds)
        removed = 0
        try:
            children = list(root.iterdir())
        except OSError:
            return 0
        for child in children:
            if not child.is_dir():
                continue
            if not child.name.startswith(("apos-conv-out-", "apos-sec-out-", "apos-pages-out-")):
                continue
            try:
                resolved = child.resolve()
                if resolved in active:
                    continue
                if child.stat().st_mtime > cutoff:
                    continue
            except OSError:
                continue
            shutil.rmtree(child, ignore_errors=True)
            removed += 1
        return removed


job_store = JobStore()
