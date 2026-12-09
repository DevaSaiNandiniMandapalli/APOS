"""Phase 9 reliability regressions."""

from __future__ import annotations

import os
import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from pypdf import PdfWriter

from app.conversion.errors import ConversionError
from app.conversion.jobs import JobStore
from app.inspect.pdf_inspector import inspect_pdf
from app.main import app


def test_orphan_output_directories_are_reaped(tmp_path: Path):
    store = JobStore()
    old = tmp_path / "apos-conv-out-old"
    recent = tmp_path / "apos-sec-out-recent"
    unrelated = tmp_path / "keep-me"
    active = tmp_path / "apos-conv-out-active"
    for directory in (old, recent, unrelated, active):
        directory.mkdir()
    old_time = time.time() - 7200
    os.utime(old, (old_time, old_time))
    active_output = active / "active.pdf"
    active_output.write_bytes(b"%PDF-1.7\n")
    job = store.create(active, active_output, "active.pdf", "application/pdf")

    removed = store.cleanup_orphan_directories(tmp_path, older_than_seconds=3600)
    assert removed == 1
    assert not old.exists()
    assert recent.exists()
    assert unrelated.exists()
    assert active.exists()

    removed_recent = store.cleanup_orphan_directories(tmp_path, older_than_seconds=0)
    assert removed_recent == 1
    assert not recent.exists()
    assert active.exists()
    store.consume(job.job_id)


def test_spoofed_host_header_is_rejected():
    client = TestClient(app)
    assert client.get("/api/health").status_code == 200
    rejected = client.get("/api/health", headers={"host": "evil.example"})
    assert rejected.status_code == 400


def test_inspector_enforces_page_limit(tmp_path: Path):
    writer = PdfWriter()
    for _ in range(301):
        writer.add_blank_page(width=100, height=100)
    path = tmp_path / "too-many-pages.pdf"
    with path.open("wb") as handle:
        writer.write(handle)
    with pytest.raises(ConversionError) as error:
        inspect_pdf(path)
    assert error.value.code == "page-limit"
