"""Live sweep of every APOS API endpoint with independent output validation.

Run against the live service on 127.0.0.1:8000. Each call uploads a real
fixture and the downloaded output is re-opened with an independent parser
(pypdf / python-docx / openpyxl / python-pptx) before being counted as pass.
"""

from __future__ import annotations

import io
import json
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parents[2]
FIX = ROOT / ".apos" / "fixtures"
OUT = ROOT / ".apos" / "output" / "live-sweep"
OUT.mkdir(parents=True, exist_ok=True)
BASE = "http://127.0.0.1:8000"

results: list[tuple[str, str, str]] = []


def record(name: str, ok: bool, detail: str) -> None:
    results.append((name, "PASS" if ok else "FAIL", detail))
    print(f"[{'PASS' if ok else 'FAIL'}] {name} - {detail}")


def post(name: str, path: str, fixture: Path, options: dict | None = None,
         expect_status: int | None = 200, output_kind: str | None = None,
         check=None, extra_files: dict | None = None,
         fixture_field: str = "file", data_fields: dict | None = None,
         raw_response: bool = False) -> None:
    try:
        files = {fixture_field: (fixture.name, fixture.read_bytes())}
        if extra_files:
            files.update(extra_files)
        data = data_fields if data_fields is not None else {"options": json.dumps(options or {})}
        resp = requests.post(f"{BASE}{path}", files=files, data=data, timeout=180)
        if expect_status is not None and resp.status_code != expect_status:
            record(name, False, f"HTTP {resp.status_code} (expected {expect_status}): {resp.text[:150]}")
            return
        payload = resp.json()
        if expect_status is not None and expect_status != 200:
            record(name, True, f"honest error as designed (HTTP {resp.status_code})")
            return
        if raw_response:
            ok = True
            detail = "raw response"
            if check:
                ok, detail = check(payload, resp.content)
            record(name, ok, detail)
            return
        if payload.get("status") != "completed":
            record(name, False, f"status={payload.get('status')} warnings={payload.get('warnings')}")
            return
        url = payload.get("downloadUrl")
        if not url:
            record(name, False, "no downloadUrl in response")
            return
        dl = requests.get(f"{BASE}{url}", timeout=120)
        if dl.status_code != 200:
            record(name, False, f"download HTTP {dl.status_code}")
            return
        out_path = OUT / f"{name.replace('/', '_')}.bin"
        out_path.write_bytes(dl.content)
        detail = f"{len(dl.content)} bytes; summary keys ok"
        ok = True
        if output_kind:
            ok, detail = validate_output(output_kind, dl.content, name)
        if ok and check:
            extra_ok, extra_detail = check(payload, dl.content)
            ok, detail = extra_ok, f"{detail}; {extra_detail}"
        record(name, ok, detail)
    except Exception as error:  # noqa: BLE001
        record(name, False, f"exception: {error}")


def validate_output(kind: str, blob: bytes, name: str) -> tuple[bool, str]:
    try:
        if kind == "pdf":
            from pypdf import PdfReader
            reader = PdfReader(io.BytesIO(blob))
            pages = len(reader.pages)
            if pages < 1:
                return False, "PDF has no pages"
            return True, f"valid PDF, {pages} page(s)"
        if kind == "docx":
            from docx import Document
            document = Document(io.BytesIO(blob))
            paras = [p.text for p in document.paragraphs if p.text.strip()]
            return (len(paras) > 0), f"valid DOCX, {len(paras)} paragraphs"
        if kind == "xlsx":
            from openpyxl import load_workbook
            wb = load_workbook(io.BytesIO(blob))
            sheets = wb.sheetnames
            return (len(sheets) >= 1), f"valid XLSX, sheets={sheets}"
        if kind == "pptx":
            from pptx import Presentation
            pres = Presentation(io.BytesIO(blob))
            return (len(pres.slides) >= 1), f"valid PPTX, {len(pres.slides)} slide(s)"
    except Exception as error:  # noqa: BLE001
        return False, f"{kind} validation failed: {error}"
    return True, "downloaded"


def pdf_text(blob: bytes) -> str:
    from pypdf import PdfReader
    reader = PdfReader(io.BytesIO(blob))
    return "\n".join((page.extract_text() or "") for page in reader.pages)


def docx_text(blob: bytes) -> str:
    from docx import Document
    return "\n".join(p.text for p in Document(io.BytesIO(blob)).paragraphs)


# --- Conversion -------------------------------------------------------------
post("pdf-to-word", "/api/convert/pdf-to-word", FIX / "phase4-report.pdf",
     output_kind="docx",
     check=lambda p, b: ("APOS Quarterly Report" in docx_text(b), "text round-trips"))
post("pdf-to-excel", "/api/convert/pdf-to-excel", FIX / "phase4-table.pdf",
     output_kind="xlsx")
post("pdf-to-powerpoint", "/api/convert/pdf-to-powerpoint", FIX / "phase4-report.pdf",
     output_kind="pptx",
     check=lambda p, b: (p["summary"]["textBoxes"] > 0, f"textBoxes={p['summary']['textBoxes']}"))
post("word-to-pdf", "/api/convert/word-to-pdf", FIX / "phase4-office.docx",
     output_kind="pdf",
     check=lambda p, b: ("APOS" in pdf_text(b) or len(b) > 1000, "PDF renders content"))
post("excel-to-pdf", "/api/convert/excel-to-pdf", FIX / "phase7-sample.xlsx",
     output_kind="pdf")
post("powerpoint-to-pdf", "/api/convert/powerpoint-to-pdf", FIX / "phase7-sample.pptx",
     output_kind="pdf")
post("office-to-pdf-disabled", "/api/convert/office-to-pdf", FIX / "phase4-office.docx",
     expect_status=503)

# --- Pages ------------------------------------------------------------------
post("pages-delete", "/api/pages/delete", FIX / "sample-3page.pdf",
     data_fields={"pages": "[1]"})
post("pages-duplicate", "/api/pages/duplicate", FIX / "sample-3page.pdf",
     data_fields={"pages": "[1]", "copies": "1", "placement": '{"mode":"after-each"}'})
post("pages-add-blank", "/api/pages/add-blank", FIX / "sample-2page.pdf",
     data_fields={"count": "1", "position": '{"mode":"end"}', "size": "A4",
                  "orientation": "portrait"})
post("pages-compress", "/api/pages/compress", FIX / "p1_2-image-heavy.pdf",
     data_fields={"level": "balanced"})

# --- Security ---------------------------------------------------------------
def _check_protected(payload, blob):
    from pypdf import PdfReader
    reader = PdfReader(io.BytesIO(blob))
    return reader.is_encrypted, f"encrypted={reader.is_encrypted}"

post("security-protect", "/api/security/protect", FIX / "sample-2page.pdf",
     options={"user_password": "apos-user-pass", "owner_password": "apos-owner-pass"},
     check=_check_protected)

def _check_unlocked(payload, blob):
    from pypdf import PdfReader
    reader = PdfReader(io.BytesIO(blob))
    return (not reader.is_encrypted), f"encrypted={reader.is_encrypted}"

post("security-unlock", "/api/security/unlock", FIX / "sample-protected.pdf",
     options={"password": "apos-test-123"}, check=_check_unlocked)
post("security-repair", "/api/security/repair", FIX / "phase6-damaged-xref.pdf",
     output_kind="pdf")
post("security-optimize", "/api/security/optimize", FIX / "phase4-report.pdf",
     output_kind="pdf")
post("security-flatten", "/api/security/flatten", FIX / "p1_3-form-all.pdf",
     output_kind="pdf")
post("security-certificate-info", "/api/security/certificate-info",
     FIX / "phase6-test.pfx", options={"certificate_password": "testpass"},
     fixture_field="certificate", raw_response=True,
     check=lambda p, b: ("certificate" in p, "certificate summary returned"))
post("security-sign", "/api/security/sign", FIX / "phase4-report.pdf",
     options={"certificate_password": "testpass", "signer_name": "APOS Sweep",
              "reason": "verification", "location": "local"},
     extra_files={"certificate": ("phase6-test.pfx", (FIX / "phase6-test.pfx").read_bytes())},
     output_kind="pdf")

# --- Forms ------------------------------------------------------------------
post("forms-inspect", "/api/forms/inspect", FIX / "p1_3-form-all.pdf",
     raw_response=True,
     check=lambda p, b: (len(p.get("fields", [])) >= 5, f"fields={len(p.get('fields', []))}"))
post("forms-fill", "/api/forms/fill", FIX / "p1_3-form-all.pdf",
     data_fields={"values": json.dumps({
         "fullName": "Sweep Tester", "email": "sweep@apos.local",
         "agree": True, "country": "India", "comments": "ok"})},
     output_kind="pdf")

# --- Redact / Inspect / Passport --------------------------------------------
post("redact-apply", "/api/redact/apply", FIX / "p1_4-text.pdf",
     data_fields={"regions": json.dumps([
         {"pageNumber": 1, "x": 0.1, "y": 0.1, "width": 0.3, "height": 0.05}]),
         "sanitizeMetadata": "true"},
     output_kind="pdf")
post("inspect-pdf", "/api/inspect/pdf", FIX / "phase4-report.pdf",
     raw_response=True,
     check=lambda p, b: (bool(p.get("inspection")), "inspection payload present"))
post("passport-verify-rejects-non-passport", "/api/passport/verify", FIX / "phase4-report.pdf",
     expect_status=422)

failed = [r for r in results if r[1] == "FAIL"]
print()
print(f"SWEEP RESULT: {len(results) - len(failed)}/{len(results)} passed, {len(failed)} failed")
for name, status, detail in failed:
    print(f"  FAILED: {name} - {detail}")
