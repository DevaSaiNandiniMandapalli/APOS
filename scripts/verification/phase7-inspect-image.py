#!/usr/bin/env python
"""Inspect a Phase 7 image output with Pillow."""

from __future__ import annotations

import json
import sys
from pathlib import Path

from PIL import Image


def main() -> None:
    if len(sys.argv) != 2:
        raise SystemExit("usage: phase7-inspect-image.py <image>")
    path = Path(sys.argv[1])
    with Image.open(path) as image:
        alpha = None
        if "A" in image.getbands():
            alpha = list(image.getchannel("A").getextrema())
        print(
            json.dumps(
                {
                    "format": image.format,
                    "mode": image.mode,
                    "width": image.width,
                    "height": image.height,
                    "size": path.stat().st_size,
                    "alpha": alpha,
                }
            )
        )


if __name__ == "__main__":
    main()
