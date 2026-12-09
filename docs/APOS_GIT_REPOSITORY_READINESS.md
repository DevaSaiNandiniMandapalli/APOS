# APOS Git Repository Readiness

**Date:** 24 November 2026  
**Status:** Plan prepared; **no Git repository initialized, no commit created, no remote configured**  
**Scope:** New Vite/FastAPI workspace only. The live APOS repository and backups are untouched.

---

## 1. Current state

| Check | Finding |
| --- | --- |
| Root `.git` directory | **Absent** |
| Root Git history | **None** |
| Root remote | **None** |
| Git installed | `2.55.0.windows.3` |
| Nested repositories | Five independent `.git` directories under `acquisitions/` |
| Root license | `UNLICENSED`; no `LICENSE` |
| Third-party notices | Missing |
| Ownership attestation | Missing |
| Existing source/backups | Preserved locally |
| Public repository | **None created** |
| Remote push | **None performed** |

The workspace cannot currently produce a meaningful commit history or provenance record. Initializing Git before ownership/license decisions would bake an unresolved legal state into the first commit.

---

## 2. Why a separate history

The new APOS implementation is not the live Next.js implementation. Its history must be separate:

- Different framework and runtime.
- Different dependency graph.
- Different deployment model.
- Different ownership/license status.
- Different release cadence.

Do not reuse the live repository, force-push its history, or merge the live history into the new repository. Do not copy live code before provenance/license review.

---

## 3. Files that must be excluded

| Path/pattern | Reason | Current `.gitignore` coverage |
| --- | --- | --- |
| `node_modules/` | Installed dependencies; large | Covered |
| `apps/apos-web/dist/` | Generated build output | Covered by `dist/` |
| `apps/apos-api/.venv/` | Local Python environment | Covered by `.venv/` |
| `**/__pycache__/`, `*.py[cod]` | Generated Python bytecode | Covered |
| `**/.pytest_cache/` | Test cache | Covered |
| `.apos/` | Local agent workspace, clones, fixtures, TLS test certs | Covered |
| `tools/` | Portable Go toolchain (~1.1 GB) | Covered |
| `backups/` | Historical backups; local-only | Covered, except `backups/README.md` |
| `deploy/env/.env.production` | Secret-bearing production config | Covered |
| `deploy/certs/` | TLS private keys/certificates | Covered |
| `deploy/.state/` | Local release tags/state | Covered |
| `test-results/`, `playwright-report/`, `coverage/` | Generated test/coverage output | **Not covered** |
| `*.log` | Runtime logs | **Not covered** |
| `.next/`, `.wrangler/` | Next/Cloudflare build state (not used by new stack, but avoid accidental import) | **Not covered** |
| `acquisitions/` | Five nested Git repositories, not APOS modules | **Not covered** |
| `*.pem`, `*.key`, `*.pfx`, `*.p12` | Private keys/certificates | Partially covered only via `deploy/certs/` |
| `.vscode/`, `.idea/`, OS metadata | Editor/OS noise | Covered |
| `*.tsbuildinfo` | Build cache | Covered |

### Critical `.gitignore` gap

The current rule:

```gitignore
.env
.env.*
!.env.example
```

will ignore `deploy/env/.env.production.example` because `.env.*` matches it, while only `.env.example` is re-included. The production template is needed in source control.

Proposed fix (do not apply yet):

```gitignore
.env
.env.*
!.env.example
!deploy/env/.env.production.example
```

---

## 4. Proposed `.gitignore` additions

Do not modify until the owner approves the Git plan.

```gitignore
# Independent upstream research repositories
acquisitions/

# Test and coverage output
test-results/
playwright-report/
coverage/
*.log

# Framework/build state that must never be imported
.next/
.wrangler/

# Local certificates/keys (keep test fixtures in .apos, which is ignored)
*.pem
*.key
*.pfx
*.p12

# Explicitly keep the production template
!deploy/env/.env.production.example
```

If certificate fixtures are later needed in tests, add narrow `!` exceptions rather than weakening the global rule.

---

## 5. Acquisition handling

Recommended: **exclude `acquisitions/` from the APOS repository** and keep the five clones as independent research repositories.

| Option | Description | Recommendation |
| --- | --- | --- |
| A. Exclude | Keep clones local; record remote/commit pins in provenance docs | **Recommended for initial commit** |
| B. Git submodules | Add each acquisition as a submodule at a pinned commit | Later, only if reproducibility requires it |
| C. Vendor source | Copy acquisition code into APOS | **Not recommended** — license/dependency and size burden |

Do not run `git add acquisitions/`. Git would either recurse into foreign histories or record gitlinks without a `.gitmodules` policy. If submodules are chosen later, add them explicitly and document the pinned commits.

Current pins:

```text
offpdf       51cb4c48e01eb85a43d55944e4af9227d5252858
parchment    ef3f023c3870f0c524131f89909466db15b6a991
pdf-master   2f30324c36b6696c015b8560745a3f088b02a4e3
pdf-toolkit  b21aee4958671ab84b566e34d8595c6f03448efb
s-pdf        30624b536a7df4425e4699ef1ab98f31cb5f8b18
```

---

## 6. Initial repository plan

**Do not execute until ownership/license/notice decisions are approved.**

### Step 0 — Preserve current state

- [ ] Create a fresh pre-Git backup of the new workspace source/config (excluding dependencies/builds).
- [ ] Confirm the live backup and incomplete-backup warning are untouched.
- [ ] Record current file inventory and checksums for source files.

### Step 1 — Resolve legal/provenance gates

- [ ] Written ownership attestation.
- [ ] Root license/terms decision.
- [ ] `THIRD-PARTY-NOTICES.md` content approved.
- [ ] Acquisition handling approved (exclude or submodules).
- [ ] No copied code without provenance note.

### Step 2 — Prepare ignore rules

- [ ] Add the proposed `.gitignore` rules.
- [ ] Fix the `.env.production.example` negation.
- [ ] Verify with `git check-ignore` / `git status --ignored` after initialization.
- [ ] Do not commit `.env.production`, certs, backups, builds or acquisitions.

### Step 3 — Initialize locally

```powershell
# Proposed, not executed
git init -b main
git add -n .
git status --short
```

Review the dry-run output before staging anything.

### Step 4 — Pre-commit audit

- [ ] No secret values in tracked files.
- [ ] No `.env.production`, `.dev.vars`, certificates or keys.
- [ ] No `node_modules`, `.venv`, `dist`, `tools`, `.apos` or `backups`.
- [ ] No `acquisitions/` gitlinks.
- [ ] No large binary fixtures beyond approved test files.
- [ ] `THIRD-PARTY-NOTICES.md` and chosen `LICENSE` present.
- [ ] README, package metadata and provenance docs consistent.
- [ ] Line endings and file modes intentional.

### Step 5 — First commit

```powershell
# Proposed, not executed
git add .
git commit -m "chore: initial APOS source import"
git tag v0.1.0-p0
```

Do not push.

### Step 6 — Remote policy

- [ ] Create a **private** remote only after approval.
- [ ] Never push secrets or backups.
- [ ] Protect `main`; require review.
- [ ] Use signed/tagged releases.
- [ ] Do not create a public repository without explicit approval.

---

## 7. Secret and large-file checks

Recommended before the first commit:

| Check | Command/approach |
| --- | --- |
| Secret patterns | `rg` for key/token/password assignments; review false positives |
| Known secret scanners | Run an approved scanner (e.g. gitleaks) in read-only mode if available |
| Env files | Confirm only `.env.example` and `.env.production.example` are tracked |
| Certificates/keys | Confirm no `.pem`, `.key`, `.pfx`, `.p12` tracked |
| Large files | List files >10 MB; exclude toolchains, images, backups |
| Nested repos | Confirm `acquisitions/` is absent from the index |
| Build output | Confirm `dist/`, `.venv/`, `node_modules/` absent |
| License/notice | Confirm root decision and third-party notices exist |

The current workspace contains `.apos/fixtures/*.pfx` and `.apos/tls-test/*.pem`; these are local test artifacts and must remain outside Git.

---

## 8. Branching and release conventions

| Item | Proposal |
| --- | --- |
| Default branch | `main` |
| Feature branches | `feature/<topic>` |
| Fix branches | `fix/<topic>` |
| Release tags | `v0.x.y` or `v0.x.y-p0` |
| Image tags | `apos-web:<tag>`, `apos-api:<tag>` |
| State files | `deploy/.state/current`, `previous` (not committed) |
| Changelog | `CHANGELOG.md` (not yet created) |

Do not use `latest` as a production tag.

---

## 9. Risks

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Initializing before license/ownership decision | First commit encodes unresolved legal state | Complete decision gates first |
| Accidentally adding acquisitions | Gitlinks/foreign histories in APOS | Exclude `acquisitions/` |
| Committing `.env.production` | Secret leak | Ignore + secret scan |
| Committing `.apos` TLS fixtures | Key leakage | `.apos/` ignored; verify |
| Committing 1+ GB tools/backups | Repository bloat | Ignore; large-file check |
| Losing existing backups | Recovery loss | Preserve; never clean/overwrite |
| Pushing to a public remote too early | Irreversible disclosure | Private remote only after approval |

---

## 10. Status

| Item | Status |
| --- | --- |
| Git repository initialized | **No** |
| First commit created | **No** |
| Remote configured | **No** |
| `.gitignore` updated | **No — plan only** |
| Ownership/license gates | **Pending** |
| Acquisition handling | **Recommended exclude; pending approval** |
| Secret/large-file scan | **Not run against a staged index** |
| Source/backups preserved | **Yes** |

No Git history was created and no source was published.
