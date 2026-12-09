# Office to PDF Engine

**Tool ID:** `office-to-pdf`
**Route:** `/tools/office-to-pdf`
**Mode:** Local APOS service (conditional)
**Status:** **Conditional — not Available**
**Current blocker:** LibreOffice is not installed on this machine.

---

## 1. Honest current state

APOS has an implemented adapter interface for DOCX/XLSX/PPTX/ODT/ODS/ODP, but it
does **not** convert those formats in this environment.

`soffice` was not found:

- `C:\Program Files\LibreOffice\program\soffice.exe` — absent.
- `C:\Program Files (x86)\LibreOffice\program\soffice.exe` — absent.
- `soffice` on `PATH` — absent.

The local API capability endpoint reports:

```json
{
  "available": false,
  "detected": false,
  "enabled": false,
  "reason": "LibreOffice (soffice) was not found on this machine. …"
}
```

The UI shows **Conditional**, explains the prerequisite and disables the convert
button (“LibreOffice required”). No fake conversion or online fallback exists.

---

## 2. Licensing decision

- LibreOffice is licensed under **MPL-2.0**.
- It is **not bundled** with APOS.
- It is a separately installed executable invoked as a subprocess.
- MPL-2.0 is file-level copyleft; APOS does not modify or embed LibreOffice
  source in this phase.
- The adapter requires explicit operator enablement, so installing LibreOffice
  alone does not silently activate conversion.

The final deployment decision must still be reviewed for the intended
distribution model.

---

## 3. Activation requirements

All four requirements must be met:

1. **Install LibreOffice locally** (a supported version with `soffice`).
2. **Review MPL-2.0 and deployment implications.**
3. **Set `APOS_ENABLE_LIBREOFFICE=1`** for the APOS API process.
4. **Pass real DOCX, XLSX and PPTX conversion tests**, including:
   - Output reopens with pypdf.
   - Page count > 0.
   - Visible content is present.
   - Cleanup and timeout behavior verified.

Only after these tests pass may the registry status change from `conditional` to
`available`.

Optional environment variables:

```text
APOS_LIBREOFFICE_PATH=C:\path\to\soffice.exe
APOS_OFFICE_TIMEOUT=150
```

---

## 4. Adapter design

```text
Upload
  → extension allowlist
  → size ≤ 50 MB
  → ZIP/OLE signature + content manifest check
  → isolated input temp directory
  → subprocess:
       soffice --headless --norestore --invisible --nodefault
               --nolockcheck --nologo
               -env:UserInstallation=<temp profile URI>
               --convert-to pdf --outdir <temp out> <input>
  → timeout with process-tree kill (taskkill /T on Windows)
  → locate produced PDF
  → validate with pypdf (not encrypted, ≥1 page)
  → one-time download token
  → delete input and LibreOffice profile
```

Security properties:

- No shell command interpolation; arguments are passed as an array.
- No arbitrary filesystem path from the browser.
- Source path is created inside a temporary directory with a sanitized basename.
- LibreOffice profile is isolated per job.
- Timeout defaults to 150 seconds.
- The API is bound to loopback.
- Existing PDF Toolkit/office endpoints are not exposed.
- No external conversion service is contacted.

---

## 5. Supported formats (when enabled)

- DOC, DOCX.
- XLS, XLSX.
- PPT, PPTX.
- ODT, ODS, ODP.

Validation:

- Legacy `.doc/.xls/.ppt` must have an OLE2 signature (`D0 CF 11 E0 A1 B1 1A E1`).
- Modern OOXML/ODF files must be valid ZIP archives with `[Content_Types].xml`
  and the expected `word/`, `xl/`, `ppt/` or `content.xml` entry.
- Renaming a file does not bypass validation.

---

## 6. API behavior

```http
POST /api/convert/office-to-pdf
Content-Type: multipart/form-data
file=<DOCX|XLSX|PPTX|ODT|ODS|ODP>
```

Without the prerequisite:

```json
HTTP 503
{
  "detail": {
    "code": "engine-unavailable",
    "message": "LibreOffice (soffice) was not found on this machine. …"
  }
}
```

The E2E test asserts that the UI remains Conditional and the button is disabled.
The pytest suite asserts the API returns 503 rather than fake output.

---

## 7. Test status

| Test | Result |
| --- | --- |
| Capability reports unavailable | Pass |
| UI shows Conditional + missing prerequisite | Pass |
| Convert button disabled | Pass |
| Valid DOCX upload returns `engine-unavailable` | Pass |
| Wrong format rejected before conversion | Pass |
| Real DOCX→PDF | **Not run — LibreOffice absent** |
| Real XLSX→PDF | **Not run — LibreOffice absent** |
| Real PPTX→PDF | **Not run — LibreOffice absent** |

This is why the tool is not Available.

---

## 8. Source

- UI: `apps/apos-web/src/features/conversion/OfficeToPdfTool.tsx`
- Registry manifest: `apps/apos-web/src/core/conversion/conversion-registry.ts`
- Endpoint: `apps/apos-api/app/conversion/router.py`
- Adapter: `apps/apos-api/app/conversion/office_to_pdf.py`
- Signature validation: `apps/apos-api/app/conversion/validation.py`
- Tests: `apps/apos-api/tests/test_converters.py`, `test_api.py`
- E2E: `scripts/verification/phase4-tools-check.mjs`
