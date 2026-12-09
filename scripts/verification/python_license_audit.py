#!/usr/bin/env python
"""Offline licence audit for an installed Python environment.

Reads package metadata from the active interpreter - no network access.
Preference order for the licence label:
  1. PEP 639 ``License-Expression``
  2. ``License ::`` trove classifiers
  3. the legacy ``License`` field, truncated to a single line

Usage:
    python scripts/verification/python_license_audit.py [--json out.json]
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from importlib import metadata
from pathlib import Path

PERMISSIVE = (
    "MIT",
    "ISC",
    "BSD",
    "APACHE",
    "PSF",
    "PYTHON SOFTWARE FOUNDATION",
    "UNLICENSE",
    "CC0",
    "ZLIB",
)


def classify(label: str, classifiers: list[str]) -> str:
    text = " ".join([label, *classifiers]).upper()
    if "AGPL" in text:
        return "strong-copyleft"
    if "LGPL" in text:
        return "weak-copyleft"
    if re.search(r"\bGPL\b", text):
        return "strong-copyleft"
    if "MPL" in text or "MOZILLA PUBLIC" in text:
        return "weak-copyleft"
    if "CC-BY" in text:
        return "attribution-required"
    if any(token in text for token in PERMISSIVE):
        return "permissive"
    if "UNLICENSED" in text or "PROPRIETARY" in text:
        return "proprietary"
    return "unknown"


def licence_label(meta) -> str | None:
    expression = meta.get("License-Expression")
    if expression:
        return expression.strip()

    classifiers = [
        value
        for key, value in (meta.items() or [])
        if key == "Classifier" and value.startswith("License ::")
    ]
    for classifier in reversed(classifiers):
        match = re.search(r"License :: (?:OSI Approved|Freeware|Other/Proprietary) :: (.+)", classifier)
        if match:
            return match.group(1).strip()

    legacy = meta.get("License")
    if legacy:
        first_line = legacy.strip().splitlines()[0].strip()
        if first_line and len(first_line) <= 120:
            return first_line
        return "see package metadata"
    return None


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--json", dest="json_out")
    args = parser.parse_args()

    packages = []
    for dist in metadata.distributions():
        meta = dist.metadata
        name = meta.get("Name") or "unknown"
        classifiers = [
            value
            for key, value in (meta.items() or [])
            if key == "Classifier" and value.startswith("License ::")
        ]
        label = licence_label(meta)
        packages.append(
            {
                "name": name,
                "version": dist.version,
                "license": label,
                "classification": classify(label or "", classifiers),
            }
        )

    packages.sort(key=lambda item: item["name"].lower())
    counts: dict[str, int] = {}
    for pkg in packages:
        counts[pkg["classification"]] = counts.get(pkg["classification"], 0) + 1

    flagged = [p for p in packages if p["classification"] != "permissive"]

    report = {
        "python": sys.version.split()[0],
        "totalPackages": len(packages),
        "counts": counts,
        "flagged": flagged,
        "packages": packages,
    }

    print(f"python {report['python']}: {len(packages)} distributions")
    for key, value in sorted(counts.items()):
        print(f"  {key}: {value}")
    if flagged:
        print("  flagged:")
        for pkg in flagged:
            print(
                f"    - {pkg['name']}=={pkg['version']} :: "
                f"{pkg['license'] or 'NO LICENSE'} ({pkg['classification']})"
            )

    if args.json_out:
        out = Path(args.json_out)
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(json.dumps(report, indent=2), encoding="utf-8")
        print(f"  wrote {out}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
