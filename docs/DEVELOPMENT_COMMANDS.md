# APOS — Development Commands

All commands run from the APOS root unless stated otherwise.

> The Python test service uses `apps/apos-api/.venv`. Install runtime and test
> dependencies with:
>
> ```powershell
> .\apps\apos-api\.venv\Scripts\python.exe -m pip install -r apps\apos-api\requirements.txt -r apps\apos-api\requirements-dev.txt
> ```

## 1. Core APOS commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the APOS web app + APOS API (supervised, foreground) |
| `npm run dev:apos` | Same as `npm run dev` |
| `npm run dev:web` | Start only `apos-web` |
| `npm run dev:api` | Start only `apos-api` |
| `npm run build` | Typecheck + production build of `apps/apos-web` |
| `npm run typecheck` | TypeScript project check |
| `npm run setup` | Read-only setup doctor |
| `npm run verify` | Phase 1 environment/repository/service checks |
| `npm run verify:browser` | Playwright responsive/theme/dashboard/Parchment checks |
| `npm run test:pdf` | API/engine PDF smoke tests |
| `npm run test:api` | Phase 4 local conversion service pytest suite |
| `npm run test:conversion` | Phase 4 real conversion E2E (7 tools, reopened outputs) |
| `npm run test:conversion:security` | Phase 4 browser/upload security checks |
| `npm run test:editor` | Phase 5 editor/organizer E2E (6 tools, reopened PDFs) |
| `npm run test:editor:security` | Phase 5 browser-local security checks |
| `npm run test:unit` | Frontend Vitest suite (Phase 3 + Phase 4) |
| `npm run test:tools` | Phase 3 six-tool browser suite |
| `npm run test:all` | Unit + API + Phase 3 + Phase 4 + Phase 5 + security suites |
| `npm run audit:licenses` | Regenerate the OffPDF/S-PDF Node and PDF Master Python licence reports |

## 2. Acquired project commands

| Command | Processes |
| --- | --- |
| `npm run dev:s-pdf` | S-PDF web (5174), API (4000), converter (8001) |
| `npm run dev:parchment` | Parchment static server (5175) |
| `npm run dev:pdf-master` | PDF Master FastAPI (5176) |
| `npm run dev:pdf-toolkit` | PDF Toolkit binary (5177) |
| `npm run dev:offpdf` | OffPDF Vite UI (1420; native tools blocked) |
| `npm run dev:all` | All nine processes, supervised in the foreground |

These are wrappers around:

```text
node scripts/development/launcher.mjs start <target>
```

Valid targets are `all`, a project id, or a process id. The launcher refuses to
start a process whose port is occupied by an unknown process.

## 3. Background mode (Windows)

Use this when the terminal cannot remain open:

```powershell
npm run dev:all:background         # starts the launcher in a hidden process
npm run dev:all:background:status  # supervisor + live process table
npm run dev:all:background:stop    # same as stop:all
npm run stop:all                   # stop apps, monitor and supervisor
```

It does not create a Windows service or scheduled task. Background logs:

- `.apos/logs/launcher.out.log`
- `.apos/logs/launcher.err.log`
- per-process `.apos/logs/<id>.log`

The supervisor writes `.apos/dev-status.json` every five seconds. The APOS API
serves that file at `/api/dev/status`; the dashboard polls it.

## 4. Status and logs

```powershell
npm run status
npm run logs
npm run logs -- s-pdf-api
npm run logs -- pdf-master
```

The table shows real PIDs, ports, health, and URLs. A dead process is shown as
`stopped` with no PID, not as running. `launcherRunning` is true only while the
supervisor or monitor heartbeat is alive.

## 5. Individual project commands

### OffPDF

```powershell
cd acquisitions\offpdf
npm run dev
npm run build
npm run test
npm run tauri:dev       # fails without Rust/Cargo
```

### S-PDF

```powershell
cd acquisitions\s-pdf
npm run build
npm run dev:api
npm run dev:web
npm run converter:dev   # from root, after converter install
```

### PDF Master

```powershell
cd acquisitions\pdf-master
.\.venv\Scripts\python -m uvicorn app.main:app --host 127.0.0.1 --port 5176
```

### Parchment

```powershell
node scripts\development\static-server.mjs acquisitions\parchment 5175
```

### PDF Toolkit

```powershell
cd acquisitions\pdf-toolkit
$env:SECUREXE_HOSTED = "1"
.\bin\pdf-toolkit.exe -port 5177 -output ..\..\.apos\output\pdf-toolkit
```

## 6. Verification reports

| Command | Output |
| --- | --- |
| `npm run verify` | `docs/verification/verify-results.json` |
| `npm run verify:browser` | `docs/verification/responsive-results.json`, `docs/verification/parchment-browser-results.json` |
| `npm run test:pdf` | `docs/verification/pdf-smoke-results.json` |
| `npm run audit:licenses` | `docs/licenses/offpdf-node.json`, `s-pdf-node.json`, `pdf-master-python.json` |
| Go build | `.apos/build/pdf-toolkit.exe` |
| Browser screenshots | `.apos/verification/screenshots/` |

## 7. Port conflicts

Default ports are fixed for Phase 1. If a port is occupied:

- Do not kill an unrelated process.
- Stop the APOS process with `npm run stop:all`.
- Find the owner with `Get-NetTCPConnection -State Listen -LocalPort <port>`.
- If the port must change, update both `scripts/development/projects.mjs` and the
  documentation; the target ports are not hard-coded into APOS UI links except
  the project registry.

## 8. Clean shutdown

```powershell
npm run stop:all
```

This uses `taskkill /T /F` on Windows for each tracked wrapper PID, which stops
the wrapper and its child tree. It also stops a detached monitor/supervisor. It
does not delete logs, outputs, fixtures, or source.

## 9. Development-only dashboard

Open http://127.0.0.1:5173/development/dashboard after enabling the Dev toggle
(or in a Vite dev build, where development mode defaults on). Routes:

- `/development/projects`
- `/development/dashboard`
- `/development/inventory`
- `/development/licenses`
- `/development/builds`

They are gated by `DevGate` and are not part of the ordinary product surface.
