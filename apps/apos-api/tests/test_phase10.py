"""Phase 10 production-readiness regressions."""

from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

from fastapi.testclient import TestClient

from app.main import app


def test_readiness_reports_core_components_without_paths():
    client = TestClient(app)
    response = client.get("/api/health/ready")
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["status"] == "ready"
    assert payload["components"]["temporaryStorage"] == "ok"
    assert payload["components"]["coreEngines"] == "ok"
    assert payload["components"]["diskSpace"] == "ok"
    assert payload["components"]["officeToPdf"] in {"available", "conditional"}
    text = response.text.lower()
    assert "c:\\" not in text
    assert "/var/" not in text
    assert "/tmp/" not in text


def test_production_mode_disables_dev_routes_and_docs():
    env = os.environ.copy()
    env["APOS_ENV"] = "production"
    env["APOS_ALLOWED_HOSTS"] = "apos.nxtgensec.org,testserver"
    env["APOS_ALLOWED_ORIGINS"] = "https://apos.nxtgensec.org"
    code = """
from fastapi.testclient import TestClient
from app.main import app
client = TestClient(app)
print(
    client.get('/api/dev/status').status_code,
    client.get('/api/dev/echo').status_code,
    client.get('/api/docs').status_code,
    client.get('/api/openapi.json').status_code,
    client.get('/api/health').status_code,
    client.get('/api/health/ready').status_code,
    client.get('/api/health', headers={'host': 'apos.nxtgensec.org'}).status_code,
    client.get('/api/health', headers={'host': 'evil.example'}).status_code,
)
"""
    result = subprocess.run(
        [sys.executable, "-c", code],
        cwd=Path(__file__).resolve().parents[1],
        env=env,
        capture_output=True,
        text=True,
        timeout=60,
    )
    assert result.returncode == 0, result.stderr
    assert result.stdout.strip() == "404 404 404 404 200 200 200 400"
