# APOS Owner Testing Environment Report

**Date:** 25 November 2026  
**Mission:** APOS-OWNER-ACCEPTANCE-2026  
**Purpose:** Provide a reproducible, local-only owner acceptance environment for the 55-tool APOS build  
**Status:** **READY FOR OWNER TESTING — NOT PUBLICLY EXPOSED**

---

## 1. Current environment

| Item | Verified state |
| --- | --- |
| APOS web | `http://127.0.0.1:8080` — HTTP 200 |
| APOS API | Internal Docker network only; no host port |
| Docker containers | `apos-web-1`, `apos-api-1` healthy |
| Web image | `apos-web:p3.2a-local` |
| API image | `apos-api:p3.2a-local` |
| `/healthz` | `ok` |
| `/api/health/ready` | `ready` |
| Office to PDF | `conditional` — LibreOffice absent |
| Live APOS | `https://apos.nxtgensec.org` — HTTP 200, independent, untouched |
| Public deployment | **Not authorized, not performed** |

Health snapshot:

```json
{"status":"ready","service":"apos-api","version":"0.6.0",
 "components":{"temporaryStorage":"ok","diskFreeMb":955673,
 "diskSpace":"ok","coreEngines":"ok","officeToPdf":"conditional"}}
```

---

## 2. Start/stop and health checks

### Start the local stack

```powershell
docker compose -f deploy/compose/docker-compose.production.yml up -d
```

### Check status

```powershell
docker ps --filter "name=apos-" --format "{{.Names}}|{{.Status}}|{{.Ports}}"
(Invoke-WebRequest -UseBasicParsing http://127.0.0.1:8080/healthz).Content
(Invoke-WebRequest -UseBasicParsing http://127.0.0.1:8080/api/health).Content
(Invoke-WebRequest -UseBasicParsing http://127.0.0.1:8080/api/health/ready).Content
```

Expected:

- Both containers report `healthy`.
- `/healthz` returns `ok`.
- `/api/health` returns `status: ok`.
- `/api/health/ready` returns `status: ready`; `officeToPdf: conditional`.

### Stop

```powershell
docker compose -f deploy/compose/docker-compose.production.yml down
```

Do **not** publish port 8000 or the API. Do **not** change DNS/TLS/Cloudflare/hosting.

---

## 3. Current local port caveat

On this machine:

- Port `8000` is occupied by a non-APOS CTF service.
- Port `8001` is occupied by another unrelated service.
- The APOS Docker API is correctly internal-only.
- The owner should use **only** `http://127.0.0.1:8080`.

Do not kill unknown port owners. Verification used an isolated API on a free port for API security probes; this does not affect the owner UI.

---

## 4. Browser matrix

Use current stable browsers:

| Browser | Required | Current automated evidence |
| --- | --- | --- |
| Microsoft Edge | Yes | Playwright Edge/Chromium |
| Google Chrome | Yes | Chromium engine; manual check required |
| Firefox | Yes where supported | **Not currently automated** — owner must test |

Viewports:

- 390 × 844 mobile.
- 1440 × 900 desktop.
- 1920 × 1080 optional.

Themes:

- Light.
- Dark.
- System.

Current automation: **828/828 layout, 207/207 theme, 138/138 contrast, 2/2 keyboard checks**. This does not replace owner browser testing.

---

## 5. Test fixtures

Use only non-sensitive fixtures under `.apos/fixtures/`. Do not use real client/medical/financial/personal documents.

| Fixture | Tool coverage |
| --- | --- |
| `sample-2page.pdf`, `sample-3page.pdf` | Merge, split, rotate, extract, counter |
| `p1_2-image-heavy.pdf` | Compression |
| `p1_3-form-all.pdf` | Fill/edit forms |
| `p1_3-no-form.pdf`, `p1_3-xfa.pdf` | Form errors |
| `p1_4-text.pdf`, `p1_4-mixed.pdf`, `p1_4-rotated.pdf` | Secure redaction |
| `phase4-report.pdf` | Conversion, Markdown, text extraction |
| `phase4-table.pdf` | PDF to Excel / Markdown tables |
| `phase4-scanned.pdf` | Scanned-PDF behavior |
| `phase4-malformed.pdf` | Malformed rejection |
| `phase4-unicode.pdf` | Unicode |
| `phase5-rotated.pdf` | Crop |
| `phase6-damaged-xref.pdf` | Repair |
| `phase6-test.pfx` | Signing (test certificate) |
| `phase6-scan.pdf` | OCR |
| `phase7-sample.docx` / `.xlsx` / `.pptx` | Office renderers |
| `phase7-alpha.png`, `phase7-photo.jpg`, `sample.webp` | Image Studio |
| `phase7-sample.csv`, `phase7-long.csv` | CSV |
| `phase8-summary.txt` | Extractive summary |
| `phase8-compare-a.pdf`, `phase8-compare-b.pdf` | Compare |
| `phase9-json-300.pdf` | 300-page P3.2A boundary |
| `p3_2-*.pdf` | Markdown structure/links/injection/columns |

Limit fixtures not bundled:

- A **>50 MB** file for the P3.2A size rejection.
- A **301+ page** PDF for the page rejection.

Create synthetic files only. Do not use real documents. Example:

```powershell
$bytes = New-Object byte[] (51MB)
[IO.File]::WriteAllBytes("$PWD\.apos\fixtures\p3_2-oversize-51mb.pdf", $bytes)
```

A zero-filled `.pdf` is expected to be rejected by size before parsing.

---

## 6. Limits and behavior

| Limit | Value |
| --- | ---: |
| PDF/Office upload | 50 MB |
| nginx request body | 60 MB |
| PDF pages | 300 |
| Conversion timeout | 120 s |
| Concurrent jobs | 2 |
| Jobs/minute/IP | 20 |
| Job TTL | 600 s |
| OCR pages | 25 |
| Inspector pages | 300 |
| P3.2A output cap | 5 MB |

Expected behavior:

- Oversized files rejected with a clear message.
- Encrypted PDFs rejected with “password-protected”.
- Malformed/non-PDF files rejected.
- Scanned PDF to Markdown reports no selectable text.
- `office-to-pdf` reports Conditional; no fake output.
- Source files remain unchanged.
- Server outputs use single-use download tokens.

---

## 7. Temporary files and downloads

- Inputs are written to a per-request temporary directory and deleted after processing.
- Outputs are deleted after the first successful download or after 600 s.
- Orphan output directories are swept after one hour.
- Current temp root contains **no leftover job directories**.
- Downloads are single-use; reusing a download link returns 404.
- Normal deletion is **not forensic erasure**; the temp volume is not encrypted by APOS.

Owner check:

```powershell
docker exec apos-api-1 sh -c "ls -la /var/lib/apos/tmp"
```

Expected: empty except `.`/`..` when idle.

---

## 8. Evidence capture

For every checklist case:

1. Use a fresh private window.
2. Record browser, OS, viewport, theme and date.
3. Capture a screenshot for the actual result.
4. Download the output; record filename and hash where applicable.
5. Keep DevTools Network open for privacy checks.
6. Record console errors.
7. Do not attach a full HAR containing sensitive content.
8. File failures in `docs/APOS_OWNER_ACCEPTANCE_BUG_REGISTER.md`.

Naming:

```text
APOS-<testID>-<YYYYMMDD>-<browser>-<PASS|FAIL|BLOCKED>.png
APOS-<testID>-output-<YYYYMMDD>.<ext>
```

Source/output hash:

```powershell
Get-FileHash .apos\fixtures\phase4-report.pdf -Algorithm SHA256
Get-FileHash .apos\owner-acceptance\phase4-report.md -Algorithm SHA256
```

---

## 9. Recommended owner order

1. Health/overview/themes/search.
2. P3.2A focused checklist (30 cases).
3. P1 core: page operations, compression, forms, redaction, passport.
4. Conversion/editor/organizer/security/repair.
5. Image/OCR/document/spreadsheet/presentation.
6. AI summary + Planned pages + automation/utility/developer.
7. Cross-cutting error/privacy/mobile/accessibility/large-file/browser checks.
8. File bugs; retest after authorized fixes.

Detailed execution: `docs/APOS_OWNER_ACCEPTANCE_GUIDE.md`.

---

## 10. Current readiness

| Area | State |
| --- | --- |
| Local web/API | **Ready** |
| Routes | **70/70** |
| 50 Available tools | **Exercised by current automated suites** |
| P3.2A | **33/33 + 36/36 independent audit** |
| Owner acceptance | **NOT STARTED** |
| Public API exposure | **None** |
| Public deployment | **Not authorized** |

**Environment classification: READY FOR LOCAL OWNER TESTING — NOT PUBLICLY EXPOSED.**
