# APOS Phase 9 — Skipped Test Register

**Date:** 22–23 November 2026  
**Rule:** A skipped test is never described as passed.

---

## 1. Register

| # | Suite / artifact | Test or check | Status | Reason | Critical to APOS? | Action |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | `npm run verify` / `docs/verification/verify-results.json` | `Parchment: dependencies installed` | Skipped | Parchment is a static-file acquisition with no package manager. There is nothing to install. | No | Keep the skip; it is environment-dependent and accurately explains the upstream project. |
| 2 | `upstream-mobile-results.json` | S-PDF 360×800 file input present | Skipped | The acquired S-PDF home page has no file input; the check only inspects the home page. | No | Intentional; tool pages are not the same as the home page. |
| 3 | `upstream-mobile-results.json` | S-PDF 390×844 file input present | Skipped | Same as above. | No | Intentional. |
| 4 | `upstream-mobile-results.json` | Parchment 360×800 file input present | Skipped | Parchment home page has no file input. | No | Intentional. |
| 5 | `upstream-mobile-results.json` | Parchment 390×844 file input present | Skipped | Same as above. | No | Intentional. |
| 6 | `upstream-mobile-results.json` | OffPDF 360×800 file input present | Skipped | OffPDF home page has no file input. | No | Intentional. |
| 7 | `upstream-mobile-results.json` | OffPDF 390×844 file input present | Skipped | Same as above. | No | Intentional. |

The six upstream checks are not APOS tool tests. They are retained to avoid
claiming that an acquired project's home page contains a file input when it does
not.

---

## 2. Current executed-test skips

The APOS-owned suites reported **no skipped tests**:

| Suite | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: |
| Unit | 68 | 0 | 0 |
| API/pytest | 44 | 0 | 0 |
| Phase 3 tools | 138 | 0 | 0 |
| Phase 3 security | 3 | 0 | 0 |
| Phase 4 tools | 175 | 0 | 0 |
| Phase 4 security | 13 | 0 | 0 |
| Phase 5 tools | 152 | 0 | 0 |
| Phase 5 security | 24 | 0 | 0 |
| Phase 6 | 121 | 0 | 0 |
| Phase 7 | 139 | 0 | 0 |
| Phase 8 | 123 | 0 | 0 |
| Phase 9 route audit | 58 | 0 | 0 |
| Phase 9 responsive/accessibility | 708 layout + 177 theme + 118 contrast + 2 keyboard | 0 | 0 |
| Phase 9 network audit | 41 routes + 8 operations | 0 | 0 |
| Phase 9 security probes | 16 pass + 1 documented gap | 0 | 0 |
| Phase 9 performance/stress | 9 | 0 | 0 |

The only skip in the main `verify` result is the Parchment dependency check
listed above.

---

## 3. Blocked, not skipped

These are blocked capabilities, not skipped tests. They must not be counted as
passes:

| Item | Blocker | Status |
| --- | --- | --- |
| Office to PDF | LibreOffice not installed; adapter disabled | Conditional |
| Compress PDF | No APOS implementation; Phase 9 not a feature phase | Planned |
| Translate Document | No approved local model/provider, credentials or consent flow | Planned |
| Real iOS/Android hardware | No devices in the environment | Unverified |
| Firefox/WebKit | Not installed/available in the audit environment | Unverified |
| Screen readers | No NVDA/JAWS/VoiceOver/TalkBack session | Unverified |
| Production TLS/DNS/reverse proxy | No deployment performed | Unverified / Phase 10 |
| Long-duration memory soak | Not performed | Unverified |

---

## 4. Conclusion

The skip register is complete for the audited environment. The single
`verify` skip is legitimate and environment-dependent. It does not hide an
untested APOS tool. Upstream skip entries are retained for honesty and are not
part of the 43-tool APOS acceptance total.
