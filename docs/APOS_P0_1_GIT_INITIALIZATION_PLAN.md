# APOS P0.1 Git Initialization Plan

**Date:** 24 November 2026  
**Status:** Plan only — **no Git repository initialized, no files staged, no commit, no remote, no push**  
**Decision ID:** D6  
**Related:** `docs/APOS_GIT_REPOSITORY_READINESS.md`, `docs/APOS_P0_1_OWNER_DECISION_REGISTER.md`, `docs/APOS_PROVENANCE_INVENTORY.md`

---

## 1. Current state

| Check | Finding |
| --- | --- |
| Root `.git` | Absent |
| Root history/remote | None |
| Git version | `2.55.0.windows.3` |
| Nested repositories | Five `.git` directories under `acquisitions/` |
| Root license | `UNLICENSED`; no `LICENSE` |
| Notices | Missing |
| Source/backups | Preserved locally |
| Secrets in workspace | `deploy/env/.env.production` exists and must remain untracked |

No Git command that changes repository state has been run.

---

## 2. Proposed root repository structure

```text
APOS/
  apps/
    apos-web/                 # React/Vite source, tests, public assets
    apos-api/                 # FastAPI source, tests, requirements
  deploy/
    compose/                  # Docker Compose profiles
    docker/                   # Dockerfiles, nginx config
    scripts/                  # deploy/backup/rollback/status/smoke
    env/
      .env.production.example # tracked template
      .env.production         # NEVER tracked
    fixtures/                 # approved non-sensitive test fixtures
  docs/                       # reports, decisions, provenance, audits
  packages/                   # reserved; empty until used
  scripts/                    # development/verification automation
  README.md
  package.json
  package-lock.json
  .gitignore
  LICENSE                     # pending D2 approval; do not create
  THIRD-PARTY-NOTICES.md      # pending D3 approval; do not create
```

Excluded from the root repository:

```text
acquisitions/                 # independent upstream Git repositories
node_modules/                 # installed dependencies
apps/apos-web/dist/           # generated build
apps/apos-api/.venv/          # local Python environment
.apos/                        # local workspaces, clones, fixtures, TLS test certs
tools/                        # portable Go toolchain
backups/                      # local backups (except policy README if approved)
deploy/env/.env.production    # secret-bearing local config
deploy/certs/                 # private keys/certificates
deploy/.state/                # local release state
test-results/, coverage/, *.log
```

---

## 3. Exact proposed `.gitignore` changes

Current relevant rules:

```gitignore
.env
.env.*
!.env.example

acquisitions/*/node_modules/
acquisitions/*/dist/
acquisitions/*/.venv/
acquisitions/*/src-tauri/target/
acquisitions/*/bin/
```

### 3.1 Required correction

`.env.*` currently ignores `deploy/env/.env.production.example`; only `.env.example` is re-included. Add:

```gitignore
!deploy/env/.env.production.example
```

### 3.2 Required exclusions

Add:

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

# Local certificates/keys (test fixtures live in .apos, which is ignored)
*.pem
*.key
*.pfx
*.p12
```

### 3.3 Keep

- `dist/` (covers `apps/apos-web/dist`).
- `.venv/` (covers API environment).
- `__pycache__/`, `*.py[cod]`, `.pytest_cache/`.
- `.apos/`, `tools/`.
- `backups/*` with `!backups/README.md`.
- `deploy/env/.env.production`, `deploy/certs/`, `deploy/.state/`.
- `.vscode/`, `.idea/`, OS metadata.
- `*.tsbuildinfo`.

### 3.4 Verify after initialization

```powershell
git check-ignore -v deploy/env/.env.production
git check-ignore -v deploy/env/.env.production.example
git check-ignore -v acquisitions/offpdf/.git
git check-ignore -v apps/apos-web/dist/index.html
```

Expected: production env ignored; example **not** ignored; acquisition `.git` ignored; build output ignored.

---

## 4. Acquisition handling

### Recommended: exclude `acquisitions/`

- Keep the five clones as independent research repositories.
- Record remotes/commits in `docs/APOS_PROVENANCE_INVENTORY.md`.
- Do not `git add acquisitions/`.
- Do not create gitlinks/submodules accidentally.

Pinned commits:

```text
offpdf       51cb4c48e01eb85a43d55944e4af9227d5252858
parchment    ef3f023c3870f0c524131f89909466db15b6a991
pdf-master   2f30324c36b6696c015b8560745a3f088b02a4e3
pdf-toolkit  b21aee4958671ab84b566e34d8595c6f03448efb
s-pdf        30624b536a7df4425e4699ef1ab98f31cb5f8b18
```

Alternatives:

| Option | Assessment |
| --- | --- |
| Exclude (recommended) | Clean APOS history; no foreign histories; clones remain local |
| Submodules | Reproducible pins, but adds `.gitmodules`, network access and update process |
| Vendor | Not recommended; license/dependency/size burden |

Do not modify or delete acquired repositories.

---

## 5. Preconditions before initialization

Do not initialize until:

- [ ] D1 ownership attestation approved.
- [ ] D2 root license/terms approved (or explicit decision to commit as `UNLICENSED`).
- [ ] D3 notice/SBOM policy approved.
- [ ] D4 acquisition handling approved.
- [ ] `.gitignore` changes reviewed.
- [ ] Pre-Git backup created and verified.
- [ ] Secret/large-file scan plan approved.

If the owner wants history before D2, the first commit can record `UNLICENSED`, but that state becomes part of history. The safer sequence is to resolve D1–D4 first.

---

## 6. Initial commit strategy

**Not executed.**

### Step 0 — Preserve state

- Create a pre-Git source/config archive excluding dependencies/builds/backups.
- Verify checksum.
- Keep the live backup untouched.

### Step 1 — Apply ignore rules (after approval)

- Add the corrections/exclusions in section 3.
- Re-check no secret paths are trackable.

### Step 2 — Initialize locally

```powershell
git init -b main
```

### Step 3 — Dry-run inventory

```powershell
git add -n .
git status --short
git status --ignored
```

Review every path. Stop if any of these appear:

- `.env.production`, `.dev.vars`, certificates/keys.
- `node_modules`, `.venv`, `dist`, `tools`, `.apos`, `backups`.
- `acquisitions/` or nested `.git` gitlinks.
- Large binary fixtures not explicitly approved.

### Step 4 — Secret/large-file scan

- Scan tracked candidates for key/token/password patterns.
- List files over an agreed size threshold.
- Confirm only approved `.env.example`/`.env.production.example` templates are present.
- Confirm no TLS private keys.

### Step 5 — Stage and commit

```powershell
git add .
git commit -m "chore: initial APOS source import"
git tag v0.1.0-p0
```

Do not push.

### Step 6 — Private remote (after approval)

Options:

| Remote | Notes |
| --- | --- |
| GitHub private | Familiar; requires account/org and access policy |
| GitLab private | Similar; CI options |
| Self-hosted | Maximum control; more ops |
| No remote | Local-only history; backup manually |

Rules:

- Private only; no public repository.
- No secrets/backups/build outputs.
- Protect `main`; require review.
- No push until explicitly approved.
- Do not rewrite history after sharing.

---

## 7. Branching and release conventions

| Item | Proposal |
| --- | --- |
| Default branch | `main` |
| Feature branches | `feature/<topic>` |
| Fix branches | `fix/<topic>` |
| Release tags | `v0.x.y` |
| Image tags | `apos-web:<tag>`, `apos-api:<tag>` |
| State files | `deploy/.state/*` untracked |
| Changelog | `CHANGELOG.md` (not yet created) |

No `latest` tags for production.

---

## 8. Backup and recovery strategy

| Item | Plan |
| --- | --- |
| Pre-Git backup | Source/config archive + checksum before init |
| Existing backups | Preserve `backups/existing-live-apos/20261123T073821Z/`; never overwrite |
| Ignored data | `node_modules`, `.venv`, `dist`, `tools`, `.apos` are reproducible/not source |
| Recovery | Restore source/config archive, reinstall dependencies, rebuild |
| Git recovery | Local bundle/tag after first commit; no remote dependency |
| Destructive cleanup | Prohibited without owner approval; never `git clean -fdx` on unverified paths |

Do not delete backups or acquired repositories.

---

## 9. Risks

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Initializing before ownership/license | First commit encodes unresolved state | D1–D4 gates |
| Committing `.env.production` | Secret leak | Ignore + dry-run + scan |
| Adding acquisitions | Gitlinks/foreign history | Exclude `acquisitions/` |
| Committing `.apos` TLS fixtures | Key leakage | `.apos/` ignored; verify |
| Large toolchain/backups | Repository bloat | Ignore + size check |
| Public remote too early | Irreversible disclosure | Private remote only after approval |
| Losing local source | Recovery risk | Pre-Git backup + checksum |

---

## 10. Status

| Item | Status |
| --- | --- |
| Git initialized | **No** |
| Files staged | **No** |
| Commit created | **No** |
| Remote configured | **No** |
| `.gitignore` modified | **No — proposal only** |
| Ownership/license/notices | **Pending** |
| Pre-Git backup | **Not created in this phase** |
| Source/backups preserved | **Yes** |

No Git state was changed.
