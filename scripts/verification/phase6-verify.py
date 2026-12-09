#!/usr/bin/env python
"""Verify a Phase 6 signed PDF with pyHanko and print a JSON result."""

from __future__ import annotations

import json
import sys
from pathlib import Path

from pyhanko.pdf_utils.reader import PdfFileReader
from pyhanko.sign.validation import validate_pdf_signature


def main() -> None:
    if len(sys.argv) != 2:
        raise SystemExit("usage: phase6-verify.py <signed.pdf>")
    path = Path(sys.argv[1])
    with path.open("rb") as stream:
        reader = PdfFileReader(stream)
        signatures = reader.embedded_signatures
        results = []
        for signature in signatures:
            status = validate_pdf_signature(signature)
            cert = status.signing_cert
            results.append(
                {
                    "intact": bool(status.intact),
                    "valid": bool(status.intact and status.valid),
                    "trusted": bool(status.trusted),
                    "coverage": str(status.coverage),
                    "subject": cert.subject.human_friendly,
                    "selfSigned": cert.subject.human_friendly
                    == cert.issuer.human_friendly,
                }
            )
    print(
        json.dumps(
            {
                "signatureCount": len(results),
                "valid": all(item["intact"] and item["valid"] for item in results),
                "trusted": all(item["trusted"] for item in results),
                "signatures": results,
            }
        )
    )


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    main()
