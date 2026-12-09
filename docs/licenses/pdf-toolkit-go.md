# PDF Toolkit — Go dependency licence audit

- Repository: https://github.com/DavidMarsanic/pdf-toolkit.git
- Commit inspected: `b21aee4958671ab84b566e34d8595c6f03448efb` (main)
- Project licence: MIT (`LICENSE` preserved)
- Go module: `github.com/DavidMarsanic/pdf-toolkit`
- Go directive: 1.25.0; built locally with the portable Go 1.27.4 toolchain in `tools/go`.

## Modules

`go list -m all` resolved the following set. Licence labels were read from the
module cache's `LICENSE`/`LICENSE.txt` files.

| Module | Version | Licence | Notes |
| --- | --- | --- | --- |
| github.com/pdfcpu/pdfcpu | v0.15.0 | Apache-2.0 | Core PDF engine; embedded in the binary. |
| github.com/clipperhouse/uax29/v2 | v2.7.0 | MIT | Indirect. |
| github.com/hhrutter/tiff | v1.0.6 | BSD-3-Clause | Indirect; Go Authors copyright. |
| github.com/inconshreveable/mousetrap | v1.1.0 | Apache-2.0 | Indirect; CLI dependency. |
| github.com/mattn/go-runewidth | v0.0.27 | MIT | Indirect. |
| github.com/spf13/cobra | v1.10.2 | Apache-2.0 | Indirect; CLI dependency. |
| github.com/spf13/pflag | v1.0.10 | Apache-2.0 | Indirect. |
| go.yaml.in/yaml/v3 | v3.0.5 | MIT OR Apache-2.0 | Dual licensed. |
| golang.org/x/crypto | v0.54.0 | BSD-3-Clause | Indirect. |
| golang.org/x/image | v0.44.0 | BSD-3-Clause | Indirect. |
| golang.org/x/mod | v0.37.0 | BSD-3-Clause | Indirect. |
| golang.org/x/net | v0.56.0 | BSD-3-Clause | Indirect. |
| golang.org/x/sync | v0.22.0 | BSD-3-Clause | Indirect. |
| golang.org/x/sys | v0.47.0 | BSD-3-Clause | Indirect. |
| golang.org/x/term | v0.45.0 | BSD-3-Clause | Indirect. |
| golang.org/x/text | v0.40.0 | BSD-3-Clause | Indirect. |
| golang.org/x/tools | v0.47.0 | BSD-3-Clause | Indirect; build tooling. |

No GPL, AGPL, LGPL, MPL, or proprietary module was found in the resolved set.
Apache-2.0 and BSD-3-Clause require preservation of notices in a redistributed
binary; keep the upstream `LICENSE` and third-party notices.

## Build and test checks

- `go vet ./...` — no findings.
- `go test ./...` — packages compile; the repository contains **no test files**
  (`[no test files]` for every package).
- `go build -o .apos/build/pdf-toolkit.exe ./cmd/pdf-toolkit` — succeeded,
  20,954,112 bytes.
- Functional API tests: 6/6 passed (merge, split, compress, protect, unprotect,
  rotate/reorder).

## Verdict

**Permissive / compatible.** This is the cleanest acquisition for APOS
integration. Preserve the MIT licence and Apache/BSD notices when redistributing
the binary or derived code.

## Caveat

The running binary is an untracked build artifact. It is excluded locally via
`acquisitions/pdf-toolkit/.git/info/exclude` (`bin/`) so the upstream worktree
stays clean. A reproducible build should use `.apos/build/` or a packaging
pipeline rather than committing binaries.
