# APOS Deployment Comparison

**Existing live site:** `https://apos.nxtgensec.org` (Next.js on Cloudflare)  
**New repository:** React/Vite + FastAPI monorepo in this workspace (not publicly deployed)  
**Comparison date:** 23 November 2026  
**Basis:** Public live audit, exact live-source commit `1c42d965`, new repository source and local verification evidence

> **Decision update (24 November 2026):** **Option C — keep both deployments independent** was explicitly selected. No public deployment, DNS, Cloudflare or TLS change was made. See `docs/APOS_OPTION_C_DECISION_REPORT.md` and `docs/APOS_DUAL_DEPLOYMENT_OPERATIONS.md`.

---

## 1. Executive comparison

The two implementations share the same product category, the same 15-studio structure and 43 registered tools, but they are **not interchangeable**.

| Area | Existing live APOS | New APOS repository |
| --- | --- | --- |
| Primary strength | Broad, polished catalogue with working Sarvam AI and a proven public deployment | Stronger local engineering, batch engine, stricter security, certificate signing, container deployment |
| Primary gap | No accessible deployment/backup control; AI key/provider dependency; visual-only signatures | **No generative AI at all**; 15 live features have no equivalent; not publicly deployed; root license missing |
| Deployment model | Cloudflare Worker + static assets | Docker Compose: nginx + FastAPI + private temp volume |
| Registry | 43/43 `available` | 43 tools: 40 `available`, 1 `conditional`, 2 `planned` |
| AI | Sarvam 105B via server-side Worker secret | None; “Summarize Document” is a local extractive summarizer |
| Database | None claimed | None |
| Accounts | None | None |
| Current public risk | Low runtime risk, high operational blind spot | High migration risk if it replaces live now |

**Conclusion:** replacing the live site today would be a functional regression, most notably in AI, forms, redaction, editors and Document Passport. A separate deployment is technically cleaner; keeping both is the safest immediate state.

---

## 2. Architecture

| Dimension | Existing live | New repository |
| --- | --- | --- |
| Frontend framework | Next.js 16.4.5, React 19, TypeScript, static export | React 19 + Vite + TypeScript + React Router |
| Styling/UI | Tailwind-based custom APOS UI, Lucide icons | Tailwind-based custom APOS UI, Lucide icons |
| Rendering | Static HTML/RSC export | SPA (`index.html` + client routing) |
| Frontend serving | Cloudflare Worker assets binding from `out/` | nginx serving `dist/` with SPA fallback |
| Backend | Cloudflare Worker, TypeScript | FastAPI/Uvicorn, Python |
| API shape | One route: `POST /api/ai` | Health, conversion, security and inspection routes under `/api/*` |
| AI | Sarvam 105B proxy | No AI provider |
| Database | None | None |
| Cache/queue | None | None |
| Job tracking | None publicly; AI request only | In-memory `JobStore`, one Uvicorn worker |
| Temporary storage | None server-side for public tools; AI text transient | Private Docker volume `/var/lib/apos/tmp`, TTL cleanup |
| Auth | None | None |
| Deployment | `wrangler deploy` to Cloudflare | Docker Compose, nginx, optional Cloudflare Tunnel |
| TLS | Cloudflare edge certificate | Cloudflare Tunnel or nginx TLS 1.2/1.3 |
| Runtime | Serverless Worker + edge | Customer-managed container host |
| Scaling | Cloudflare-managed | Single API worker by design; scale requires shared job store |
| Operational burden | Low (serverless) | Medium–high (host patching, Docker, volume, tunnel, backups) |

### Architecture implication

The live site is operationally simple but account-dependent. The new stack is more controllable and more security-hardened at the application layer, but it introduces a server, container lifecycle, private volume, TLS/tunnel configuration and a one-worker scaling constraint.

---

## 3. Registry comparison

| Item | Live | New |
| --- | ---: | ---: |
| Studios | 15 | 15 |
| Registered tools | 43 | 43 |
| Available | 43 | 40 |
| Conditional | 0 | 1 (`office-to-pdf`) |
| Planned | 0 | 2 (`compress-pdf`, `translate-document`) |
| Browser-local claims | 38 | Mostly browser; server API used for some conversions/security |
| AI tools | 3 | 0 generative; 1 local extractive summary |
| Public API routes | 1 | 0 public (new stack not deployed) |

Studio IDs also differ in several places (`pdf-organizer-layout` vs `pdf-organizer`, `pdf-security-signature` vs `pdf-security`, `ocr-scanning-studio` vs `ocr-scanning`). Any replacement must map navigation, links and SEO URLs deliberately.

---

## 4. Tool-by-tool comparison

Legend: **Same** = equivalent route/function; **Changed** = equivalent capability but different route/scope; **None** = no direct equivalent in the new repository.

| # | Live tool | Live route | New equivalent | New status | Assessment |
| ---: | --- | --- | --- | --- | --- |
| 1 | Merge PDF | `/tools/merge-pdf` | `merge-pdf` | Available | Same |
| 2 | Split PDF | `/tools/split-pdf` | `split-pdf` | Available | Same |
| 3 | Rotate PDF | `/tools/rotate-pdf` | `rotate-pdf` | Available | Same |
| 4 | PDF to Office | `/tools/pdf-to-office` | `pdf-to-word`, `pdf-to-excel`, `pdf-to-powerpoint` | Available | Changed — one combined tool becomes three |
| 5 | Edit PDF | `/tools/edit-pdf` | `edit-pdf-text` | Available | Changed — live covers annotation/visual replacement; new focuses on text editing |
| 6 | Fill PDF form | `/tools/pdf-forms` | — | — | **None** |
| 7 | Reorder PDF pages | `/tools/organize-pages` | `reorder-pages` | Available | Changed route |
| 8 | Delete PDF pages | `/tools/delete-pdf-pages` | — | — | **None** |
| 9 | Extract PDF pages | `/tools/extract-pdf-pages` | `extract-pages` | Available | Changed route |
| 10 | Duplicate PDF pages | `/tools/duplicate-pdf-pages` | — | — | **None** |
| 11 | Add blank PDF pages | `/tools/add-blank-pdf-pages` | — | — | **None** |
| 12 | Sign PDF | `/tools/sign-pdf` | `sign-pdf` | Available | Same route; new adds certificate signing/verification |
| 13 | Protect PDF | `/tools/protect-pdf` | `protect-pdf` | Available | Same |
| 14 | Redact PDF | `/tools/redact-pdf` | — | — | **None** |
| 15 | Unlock PDF | `/tools/unlock-pdf` | `unlock-pdf` | Available | Same |
| 16 | Compress PDF | `/tools/compress-pdf` | `compress-pdf` | **Planned** | **Regression** — live available, new not implemented |
| 17 | Repair PDF | `/tools/repair-pdf` | `repair-pdf` | Available | Same |
| 18 | Optimize PDF | `/tools/optimize-pdf` | `optimize-pdf` | Available | Same |
| 19 | Verify & Compare | `/tools/verify-compare` | `verify-compare` | Available | Same |
| 20 | PDF to Images | `/tools/pdf-to-images` | `pdf-to-images` | Available | Same |
| 21 | PDF to Text | `/tools/pdf-to-text` | `extract-text` | Available | Changed route/location |
| 22 | PDF to HTML | `/tools/pdf-to-html` | — | — | **None** |
| 23 | PDF to Markdown | `/tools/pdf-to-markdown` | — | — | **None** |
| 24 | Images to PDF | `/tools/images-to-pdf` | `images-to-pdf` | Available | Same |
| 25 | PDF Watermark | `/tools/pdf-watermark` | `watermark-pdf` | Available | Changed route |
| 26 | PDF Page Numbers | `/tools/pdf-page-numbers` | `page-numbers` | Available | Changed route |
| 27 | Image converter | `/tools/image-converter` | `image-convert` | Available | Changed route |
| 28 | Image OCR | `/tools/ocr-image` | — | — | **None** — new has OCR PDF only |
| 29 | OCR PDF | `/tools/ocr-pdf` | `ocr-pdf` | Available | Same |
| 30 | Document editor | `/tools/document-editor` | — | — | **None** |
| 31 | Document to PDF | `/tools/document-to-pdf` | `word-to-pdf`, `markdown-to-pdf` | Available | Changed — split by input format |
| 32 | Spreadsheet Editor | `/tools/spreadsheet-editor` | — | — | **None** |
| 33 | Presentation Editor | `/tools/presentation-editor` | — | — | **None** |
| 34 | Spreadsheet to PDF | `/tools/spreadsheet-to-pdf` | `excel-to-pdf`, `csv-to-pdf` | Available | Changed — split by input format |
| 35 | Presentation to PDF | `/tools/presentation-to-pdf` | `powerpoint-to-pdf` | Available | Changed route |
| 36 | AI assistant | `/tools/ai-assistant` | — | — | **None** |
| 37 | Document summary | `/tools/document-summary` | `summarize-document` | Available | **Semantic regression** — live uses Sarvam; new is local extractive only |
| 38 | AI document agent | `/tools/ai-document-agent` | — | — | **None** |
| 39 | Convert anything | `/tools/universal-converter` | — | — | **None** |
| 40 | Workflow builder | `/tools/workflow-builder` | `workflow-builder` | Available | Same |
| 41 | File inspector | `/tools/file-inspector` | `pdf-inspector` | Available | Changed — narrower name, deeper PDF inspection |
| 42 | Document Passport | `/tools/document-passport` | — | — | **None** |
| 43 | PDF metadata | `/tools/pdf-metadata` | `pdf-metadata` | Available | Same |

### Counts

| Category | Count |
| --- | ---: |
| Same route | 15 (14 available equivalents + `compress-pdf`, which is Planned) |
| Changed route or split capability | 13 |
| No direct new equivalent | 15 |
| Live `available` but new `planned` | 1 (`compress-pdf`) |
| New available tools with no live equivalent | 10 + certificate signing capability (some partial overlap) |

### New capabilities not present live

- N-up layout (`nup-layout`)
- Crop PDF (`crop-pdf`)
- Flatten PDF (`flatten-pdf`)
- Image compressor (`image-compress`)
- Image resize (`image-resize`)
- Batch conversion engine (`batch-convert`)
- PDF to JSON (`pdf-to-json`)
- PDF Inspector (`pdf-inspector`)
- API Playground (`api-playground`)
- Page counter (`page-counter`)
- Cryptographic PDF certificate signing and signature verification
- Separate Word/Excel/PowerPoint export tools
- Docker/nginx production packaging, private temp volume, expiring download tokens
- Stricter self-only CSP

Some of these are genuine differentiators; others are narrower re-implementations of live capabilities.

---

## 5. AI comparison

| Dimension | Live | New |
| --- | --- | --- |
| Provider | Sarvam AI | None |
| Model | `sarvam-105b` default | None |
| Tasks | Summarize, rewrite, explain, chat, document transform | Local extractive summary only |
| AI tools | AI assistant, Document summary, AI document agent | None generative |
| Key handling | Server-side Cloudflare Worker secret | No AI key |
| Input limits | 12,000 characters; 128 KiB body | 500,000 extracted characters for local summary |
| Rate limit | 20/IP/600s per isolate | N/A |
| Data sent externally | Extracted text to Sarvam for 3 tools | None for summary; no external model |
| Output style | Generative/abstractive | Extractive — selects source sentences |
| Failure mode | Provider/key/quota outage disables tools | No provider dependency |

This is the single largest functional difference. A replacement would remove three working AI tools and change the fourth from a generative summary to a sentence-selection summary. The new UI is honest about this (“extractive, not AI-generated”), but it is not feature parity.

---

## 6. Privacy and security comparison

| Control | Live | New |
| --- | --- | --- |
| CSP | `unsafe-inline` scripts, jsDelivr, Google Fonts, Cloudflare Insights | Self-only scripts/styles; no external font/CDN origins |
| External fonts | Google Fonts | Self-hosted/no external |
| AI data egress | Extracted text to Sarvam | None |
| Server document egress | Optional server mode; not deployed | Same-origin FastAPI; only if server tool used |
| API exposure | `/api/ai` public | `/api` proxied through nginx; port 8000 not published |
| Rate limiting | Worker per-isolate in-memory | API in-memory; one worker |
| Upload limits | Browser/feature-specific; AI 128 KiB | 50 MB upload, 60 MB nginx body, 300 pages, 120 s timeout, 2 concurrent |
| Temp cleanup | N/A for browser tools | Per-job dirs, TTL 600 s, orphan sweep |
| Download tokens | N/A | Single-use, expiring |
| Process isolation | Serverless isolate | Non-root UID, read-only root, `cap_drop: ALL`, `no-new-privileges`, private volume |
| Authentication | None | None |
| Certificate signing | Visual signature only | Cryptographic signing/verification via pyHanko |
| API security headers | JSON responses lack CSP/nosniff/HSTS | nginx applies headers to app responses |
| Secrets in backup | None included | None included |
| License | MIT | **UNLICENSED / no root LICENSE** |

### Security assessment

The new stack has stronger application-layer hardening. The live site has a weaker CSP and no header coverage on API JSON, but a much smaller attack surface: static assets plus one AI proxy.

Neither implementation has authentication. The new architecture documentation explicitly says public multi-user exposure requires an authentication and abuse-control decision. Replacing the live site with an unauthenticated FastAPI host would increase exposure unless that decision is made.

---

## 7. Dependencies and licensing

| Item | Live | New |
| --- | --- | --- |
| Web runtime dependencies | 17 direct npm | 13 direct npm |
| Backend dependencies | Optional FastAPI set (not deployed) | Pinned FastAPI, pypdf, pdfplumber, python-docx, openpyxl, python-pptx, Pillow, reportlab, pyHanko, cryptography |
| Known AGPL/GPL in shipped runtime | Not indicated for live browser/Worker path | Current `requirements.txt` explicitly excludes PyMuPDF, MuPDF, Ghostscript and Poppler |
| Acquisition licensing risk | N/A | Documented AGPL/copyleft gate for acquired engines; must not be shipped without a license decision |
| Project license | MIT | Root `package.json` says `UNLICENSED`; no root `LICENSE` file found |
| Distribution implication | Permissive MIT | **Release blocker** for public distribution until a license is chosen |

The new repository contains a detailed AGPL impact report for acquired projects. That is a risk assessment, not proof that the current production images are clean. The current Python requirements are permissive/conditional (pyHanko, pikepdf-adjacent operations, etc.), but a formal license review is still required before public distribution.

---

## 8. Infrastructure, operations and cost

| Dimension | Live | New |
| --- | --- | --- |
| Hosting | Cloudflare Workers + assets | Customer-managed Docker host + nginx + FastAPI |
| TLS | Cloudflare edge, automatic | Cloudflare Tunnel or nginx certificate |
| DNS | Cloudflare zone, already live | New record/route required; not created |
| Monitoring | Worker observability; account access unavailable | `status.sh`, health/readiness, container health checks |
| Backups | No verified schedule; source/public backup created | Config backup script; secrets excluded; local restore tested |
| Rollback | Worker version/redeploy (not tested remotely) | Image-tag rollback script (tested locally) |
| Scaling | Cloudflare-managed | One API worker; scale requires shared store |
| Patching | Provider-managed runtime | Operator-managed OS, Docker, Python, nginx |
| Public deployment status | **Live** | **Not deployed** |

### Indicative monthly cost

These are planning ranges in USD, not quotes. No purchase was made.

| Option | Indicative cost | Notes |
| --- | --- | --- |
| Current live only | **$0–$5/month** + Sarvam usage + domain renewal | Cloudflare Workers free/paid tier; actual plan unknown |
| Live + separate new stack | **$5–$30/month** additional | Small VPS or container host; 1–2 GB RAM; tunnel/TLS often free; no AI cost in new stack |
| Replace live with new stack | **$5–$30/month** hosting + operations time | Removes Cloudflare Worker AI dependency but adds server operations |
| Keep both, no new deployment | **$0 additional** | Current state; no public validation of new stack |

A host running LibreOffice conversions needs more memory than a static-only host; 2 GB is a safer minimum for the optional Office engine. The new repository’s own docs note that a 512 MB free tier is not suitable for LibreOffice.

---

## 9. Data migration and loss risk

| Data type | Live location | Migration need | Risk |
| --- | --- | --- | --- |
| User accounts | None | None | None |
| Server-side user documents | None claimed | None | Low, but runtime unverified |
| Browser preferences | LocalStorage per origin | Optional | Low — users may lose theme/sidebar state if origin/keys change |
| AI history | None found | None | None |
| Download jobs | None live | None | None |
| SEO/bookmark URLs | Live routes | Redirect map | **Medium–high** — 13 changed routes + 15 removed routes |
| `llms.txt`/sitemap content | Live generated | Regenerate + verify | Medium — search/AI crawler expectations change |
| Cloudflare configuration | Account | Export/restore | **High** — no access today |
| Sarvam integration | Worker secret + provider account | Recreate if replaced | **High** — key/quota/provider dependency |

There is no evidence of a database or persistent user-document store to migrate. That lowers data-migration risk but does **not** prove the absence of private runtime state; Cloudflare account access is required to confirm.

---

## 10. Deployment risks

| Risk | Replace (A) | Separate (B) | Keep both (C) |
| --- | --- | --- | --- |
| Live outage during cutover | High | None | None |
| Loss of AI tools | **High** | None | None |
| Loss of 15 live-only features | **High** | None | None |
| SEO/bookmark breakage | **High** | Low (new domain) | None |
| Duplicate maintenance | Medium | High | Medium |
| Host/container operations | High | High | Low (new not deployed) |
| TLS/DNS misconfiguration | High | Medium | None |
| Secret loss | Medium | Medium | None |
| Cost increase | Medium | Medium | Low |
| Public validation of new stack | Yes (risky) | Yes (safe) | No |

---

## 11. Deployment options

### Option A — Replace the existing site

Deploy the new Vite/FastAPI stack to `apos.nxtgensec.org`.

**Requirements**

- [ ] Complete verified backup, including Cloudflare configuration.
- [ ] Tested remote rollback, not just local restore.
- [ ] Data migration assessment (no DB identified; confirm runtime).
- [ ] Cloudflare routing/tunnel plan.
- [ ] TLS verification for the chosen edge/origin model.
- [ ] Maintenance window and named rollback owner.
- [ ] Explicit written authorization.
- [ ] Feature-parity decision for AI and the 15 live-only tools.

**Indicative downtime:** 60–120 minutes for cutover, with a 2–4 hour rollback window. A same-Worker redeploy would be faster, but the new stack is not a Worker deployment.

**Verdict:** **Not ready.** It would remove working AI and several live tools, and remote rollback is blocked. Do not choose A yet.

---

### Option B — Separate deployment

Keep the current Next.js site unchanged; deploy the new stack to an approved subdomain.

**Requirements**

- [ ] New hosting target (VPS/container host or approved platform).
- [ ] DNS record proposal; **no record created in this task**.
- [ ] Independent TLS certificate or tunnel route.
- [ ] Independent monitoring and alerting.
- [ ] Independent backups and restore test.
- [ ] No shared writable storage with the live site.
- [ ] Clear “preview/beta” labeling to avoid user confusion.
- [ ] Approval for the subdomain and hosting cost.

**Advantages:** no live risk; real public validation; independent rollback; can compare behavior side by side.

**Disadvantages:** double operations; duplicate SEO/content; two domains to monitor; user confusion; cost.

**Indicative cost:** $5–$30/month additional, plus operator time.

**Verdict:** **Best path if public validation of the new stack is required.**

---

### Option C — Preserve both and defer deployment

Keep the live site and the new repository independent until a migration decision is made.

**Current state:** this is the state after the audit. Nothing was deployed or changed.

**Advantages:** zero live risk; no additional hosting; time to close feature gaps (AI, forms, redaction, editors, Document Passport, Compress); time to obtain Cloudflare access and a real remote rollback test.

**Disadvantages:** no public validation of the new stack; two codebases drift; maintenance effort continues; no migration decision.

**Indicative cost:** current live cost only.

**Verdict:** **Safest immediate option and the recommended default until approval.**

---

## 12. Feature-only summary

### Live-only (15 tools)

`pdf-forms`, `delete-pdf-pages`, `duplicate-pdf-pages`, `add-blank-pdf-pages`, `redact-pdf`, `pdf-to-html`, `pdf-to-markdown`, `ocr-image`, `document-editor`, `spreadsheet-editor`, `presentation-editor`, `ai-assistant`, `ai-document-agent`, `universal-converter`, `document-passport`.

Plus one status regression: live `compress-pdf` is available; new is planned.

### New-only (available capabilities)

- `nup-layout`
- `crop-pdf`
- `flatten-pdf`
- `image-compress`
- `image-resize`
- `batch-convert`
- `pdf-to-json`
- `pdf-inspector` (deeper than live File inspector)
- `api-playground`
- `page-counter`
- Certificate-based PDF signing and signature verification
- Docker/nginx production packaging and isolated temp storage

### Semantic differences

- `document-summary` (generative Sarvam) vs `summarize-document` (local extractive).
- `edit-pdf` (annotation/visual replacement) vs `edit-pdf-text` (text editing).
- `pdf-to-office` (one combined tool) vs three separate export tools.
- `sign-pdf` (visual only live) vs certificate signing in the new backend.

---

## 13. Route change map for any future migration

| Live route | New route | Action |
| --- | --- | --- |
| `/tools/organize-pages` | `/tools/reorder-pages` | 301 redirect |
| `/tools/extract-pdf-pages` | `/tools/extract-pages` | 301 redirect |
| `/tools/pdf-watermark` | `/tools/watermark-pdf` | 301 redirect |
| `/tools/pdf-page-numbers` | `/tools/page-numbers` | 301 redirect |
| `/tools/image-converter` | `/tools/image-convert` | 301 redirect |
| `/tools/pdf-to-text` | `/tools/extract-text` | 301 redirect |
| `/tools/pdf-to-office` | `/tools/pdf-to-word` (and Excel/PowerPoint) | 301 to Word, with in-page links |
| `/tools/document-to-pdf` | `/tools/word-to-pdf` or `/tools/markdown-to-pdf` | 301 by intent; may need a chooser page |
| `/tools/spreadsheet-to-pdf` | `/tools/excel-to-pdf` or `/tools/csv-to-pdf` | 301 by intent |
| `/tools/presentation-to-pdf` | `/tools/powerpoint-to-pdf` | 301 redirect |
| `/tools/file-inspector` | `/tools/pdf-inspector` | 301 redirect |
| `/tools/document-summary` | `/tools/summarize-document` | 301, but disclose semantic change |
| `/tools/edit-pdf` | `/tools/edit-pdf-text` | 301, but verify capability parity |
| `/tools/compress-pdf` | same route, but planned | Do not redirect until implemented |

No redirects have been created.

---

## 14. Recommendation

1. **Do not replace the live site now.** Feature parity, AI replacement and remote rollback are unresolved.
2. **Keep both implementations independent** (Option C) while closing the gaps.
3. If public validation is required, choose **Option B** with an approved subdomain, independent TLS, monitoring and backups.
4. Revisit **Option A** only after:
   - Cloudflare account access and a full configuration export exist;
   - a remote restore has been tested;
   - the AI decision is made (keep Sarvam, add another provider, or accept extractive-only);
   - the 15 live-only tools and `compress-pdf` are either ported or explicitly accepted as removed;
   - a route/SEO redirect plan is approved;
   - the new repository has a chosen license.

---

## 15. Actions not performed

- No deployment of the new repository.
- No DNS record or subdomain creation.
- No Cloudflare or TLS change.
- No live-site replacement or service stop.
- No data migration.
- No code merge or copy from live to new.
- No purchase of hosting.
