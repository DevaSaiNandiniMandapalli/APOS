"""Original-vs-converted comparison for real user documents.

Converts each document through every applicable APOS API route, downloads the
output, and measures content coverage: what fraction of the original's text
lines appear in the converted file. Coverage is computed with normalized text
(whitespace/case collapsed) and missing lines are listed for diagnosis.
"""

from __future__ import annotations

import io
import json
import re
import sys
from pathlib import Path

import requests

TMP = Path(r"C:\Users\devas\AppData\Roaming\ai.awmate.desktop\runtime\tmp\awmate")
OUT = TMP / "compare-out"
OUT.mkdir(exist_ok=True)
BASE = "http://127.0.0.1:8000"

_WS = re.compile(r"\s+")

# Mirror the renderer's glyph fallback so source lines match their ASCII
# approximations in converted output (arrows, checkboxes, box drawing).
_GLYPH_FALLBACKS = {
    "\u2190": "<-", "\u2192": "->", "\u2191": "^", "\u2193": "v", "\u2194": "<->",
    "\u2610": "[ ]", "\u2611": "[x]", "\u2612": "[x]",
    "\u2713": "[v]", "\u2714": "[v]", "\u2715": "x", "\u2717": "x", "\u2718": "x",
    "\u2500": "-", "\u2501": "-", "\u2502": "|", "\u2503": "|",
    "\u250c": "+", "\u2510": "+", "\u2514": "+", "\u2518": "+",
    "\u251c": "+", "\u2524": "+", "\u252c": "+", "\u2534": "+", "\u253c": "+",
    "\u2550": "=", "\u2551": "|",
    "\u2605": "*", "\u2606": "*",
    "\u25aa": ".", "\u25ab": ".", "\u25a0": "[#]", "\u25a1": "[ ]",
    "\u25b6": ">", "\u25c0": "<", "\u25ba": ">", "\u25c4": "<",
}
_GLYPH_PATTERN = re.compile("|".join(re.escape(key) for key in _GLYPH_FALLBACKS))


def norm(text: str) -> str:
    text = _GLYPH_PATTERN.sub(lambda m: _GLYPH_FALLBACKS[m.group()], text)
    return _WS.sub(" ", text).strip().lower()


def pdf_lines(blob: bytes) -> list[str]:
    from pypdf import PdfReader
    reader = PdfReader(io.BytesIO(blob))
    lines = []
    for page in reader.pages:
        lines.extend((page.extract_text() or "").splitlines())
    return [norm(line) for line in lines if norm(line)]


def docx_lines(blob: bytes) -> list[str]:
    from docx import Document
    document = Document(io.BytesIO(blob))
    lines = [p.text for p in document.paragraphs]
    for table in document.tables:
        for row in table.rows:
            for cell in row.cells:
                lines.append(cell.text)
    return [norm(line) for line in lines if norm(line)]


def xlsx_values(blob: bytes) -> list[str]:
    from openpyxl import load_workbook
    wb = load_workbook(io.BytesIO(blob), data_only=True)
    values = []
    for ws in wb.worksheets:
        for row in ws.iter_rows():
            for cell in row:
                if cell.value is not None:
                    values.append(str(cell.value))
    return [norm(v) for v in values if norm(v)]


def pptx_lines(blob: bytes) -> list[str]:
    from pptx import Presentation
    pres = Presentation(io.BytesIO(blob))
    lines = []
    for slide in pres.slides:
        for shape in slide.shapes:
            if getattr(shape, "has_text_frame", False) and shape.has_text_frame:
                lines.extend(shape.text_frame.text.splitlines())
            if getattr(shape, "has_table", False) and shape.has_table:
                for row in shape.table.rows:
                    for cell in row.cells:
                        lines.append(cell.text)
    return [norm(line) for line in lines if norm(line)]


def coverage(source_lines: list[str], target_text: str) -> tuple[float, list[str]]:
    """Fraction of source lines whose normalized text appears in the target.

    As a fallback, matches with all whitespace removed on both sides, so text
    that renders correctly but wraps inside narrow table cells still counts.
    """
    target = norm(target_text)
    target_compact = target.replace(" ", "")
    if not source_lines:
        return 1.0, []
    hit = 0
    missing = []
    for line in source_lines:
        if line in target or line.replace(" ", "") in target_compact:
            hit += 1
        else:
            missing.append(line[:70])
    return hit / len(source_lines), missing


def convert(name: str, path: str, fixture: Path, options: dict | None = None):
    files = {"file": (fixture.name, fixture.read_bytes())}
    data = {"options": json.dumps(options or {})}
    resp = requests.post(f"{BASE}{path}", files=files, data=data, timeout=600)
    if resp.status_code != 200:
        return None, f"HTTP {resp.status_code}: {resp.text[:200]}"
    payload = resp.json()
    if payload.get("status") != "completed":
        return None, f"status={payload.get('status')}"
    dl = requests.get(f"{BASE}{payload['downloadUrl']}", timeout=300)
    out_path = OUT / f"{name}{Path(payload.get('fileName', 'out')).suffix or '.pdf'}"
    out_path.write_bytes(dl.content)
    return out_path, None


results = []


def report(name: str, cov: float | None, detail: str, missing=None, *, info: bool = False):
    results.append((name, cov, detail))
    if info:
        print(f"[PASS] {name}: {detail}")
        return
    cov_str = f"{cov*100:.1f}% coverage" if cov is not None else "FAILED"
    print(f"[{'PASS' if cov is None or cov >= 0.95 else 'LOW ' if cov >= 0.7 else 'FAIL'}] {name}: {cov_str} - {detail}")
    if missing:
        for line in missing[:8]:
            print(f"        missing: {line!r}")
        if len(missing) > 8:
            print(f"        ... and {len(missing) - 8} more")


# --- DOCX -> PDF -------------------------------------------------------------
for docx_name in ["dns-report.docx", "bcssl-lab.docx", "sample-3page.docx"]:
    src = TMP / docx_name
    out, err = convert(docx_name, "/api/convert/word-to-pdf", src)
    if err:
        report(f"docx->pdf {docx_name}", None, err)
        continue
    cov, missing = coverage(docx_lines(src.read_bytes()), "\n".join(pdf_lines(out.read_bytes())))
    report(f"docx->pdf {docx_name}", cov, f"{out.name} ({out.stat().st_size//1024} KB)", missing)

# --- XLSX -> PDF -------------------------------------------------------------
for xlsx_name in ["fortigate-dns.xlsx", "darksec-eval.xlsx"]:
    src = TMP / xlsx_name
    out, err = convert(xlsx_name, "/api/convert/excel-to-pdf", src)
    if err:
        report(f"xlsx->pdf {xlsx_name}", None, err)
        continue
    cov, missing = coverage(xlsx_values(src.read_bytes()), "\n".join(pdf_lines(out.read_bytes())))
    report(f"xlsx->pdf {xlsx_name}", cov, f"{out.name} ({out.stat().st_size//1024} KB)", missing)

# --- PPTX -> PDF -------------------------------------------------------------
for pptx_name in ["ethical-hacking.pptx", "darksec-predictmed.pptx", "sample-3page.pptx"]:
    src = TMP / pptx_name
    out, err = convert(pptx_name, "/api/convert/powerpoint-to-pdf", src)
    if err:
        report(f"pptx->pdf {pptx_name}", None, err)
        continue
    cov, missing = coverage(pptx_lines(src.read_bytes()), "\n".join(pdf_lines(out.read_bytes())))
    report(f"pptx->pdf {pptx_name}", cov, f"{out.name} ({out.stat().st_size//1024} KB)", missing)

# --- PDF -> DOCX -------------------------------------------------------------
for pdf_name in ["malware-qa.pdf", "resume.pdf"]:
    src = TMP / pdf_name
    out, err = convert(pdf_name, "/api/convert/pdf-to-word", src)
    if err:
        report(f"pdf->docx {pdf_name}", None, err)
        continue
    cov, missing = coverage(pdf_lines(src.read_bytes()), "\n".join(docx_lines(out.read_bytes())))
    report(f"pdf->docx {pdf_name}", cov, f"{out.name} ({out.stat().st_size//1024} KB)", missing)

# --- PDF -> PPTX -------------------------------------------------------------
src = TMP / "malware-qa.pdf"
out, err = convert("malware-qa-pptx", "/api/convert/pdf-to-powerpoint", src)
if err:
    report("pdf->pptx malware-qa.pdf", None, err)
else:
    cov, missing = coverage(pdf_lines(src.read_bytes()), "\n".join(pptx_lines(out.read_bytes())))
    report("pdf->pptx malware-qa.pdf", cov, f"{out.name} ({out.stat().st_size//1024} KB)", missing)

# --- PDF -> XLSX (only meaningful for table PDFs; malware-qa is a quiz) -------
# A quiz PDF with no tables is correctly refused (HTTP 422 no-tables) instead
# of fabricating a spreadsheet - honest behavior, verified as such.
src = TMP / "malware-qa.pdf"
try:
    files = {"file": (src.name, src.read_bytes())}
    resp = requests.post(f"{BASE}/api/convert/pdf-to-excel", files=files,
                         data={"options": "{}"}, timeout=300)
    if resp.status_code == 422 and "no-tables" in resp.text:
        report("pdf->xlsx malware-qa.pdf (no tables -> honest refusal)", None,
               "correctly refused: no extractable tables (HTTP 422)", info=True)
    else:
        report("pdf->xlsx malware-qa.pdf (no tables -> honest refusal)", None,
               f"unexpected HTTP {resp.status_code}")
except Exception as error:  # noqa: BLE001
    report("pdf->xlsx malware-qa.pdf (no tables -> honest refusal)", None,
           f"exception: {error}")

print()
low = [(n, c) for n, c, _ in results if c is not None and c < 0.95]
failed = [(n, d) for n, c, d in results if c is None]
print(f"COMPARISON RESULT: {len(results) - len(low) - len(failed)}/{len(results)} at >=95% coverage; "
      f"{len(low)} below 95%; {len(failed)} failed")
for name, cov in low:
    print(f"  LOW: {name} ({cov*100:.1f}%)")
for name, detail in failed:
    print(f"  FAILED: {name} - {detail}")
