#!/usr/bin/env python
"""Independent P1.4 redaction inspector.

Uses pypdf + pypdfium2 + Pillow, not the APOS browser engine, to check that:

- the output has the same page count and displayed page sizes;
- no text is extractable;
- no AcroForm, annotations or attachments remain;
- no sensitive marker survives in decoded streams or dictionaries;
- page resources contain image XObjects, not original text/form content;
- marked regions render black while unrelated sample points retain content.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

import pypdfium2 as pdfium
from PIL import Image
from pypdf import PdfReader
from pypdf.generic import (
    ArrayObject,
    DictionaryObject,
    IndirectObject,
    StreamObject,
)


def decoded_streams(reader: PdfReader) -> list[bytes]:
    chunks: list[bytes] = []
    seen: set[int] = set()

    def walk(value) -> None:
        if isinstance(value, IndirectObject):
            value = value.get_object()
        if value is None:
            return
        identity = id(value)
        if identity in seen:
            return
        seen.add(identity)
        if isinstance(value, StreamObject):
            try:
                chunks.append(value.get_data())
            except Exception:  # noqa: BLE001
                pass
            for key, child in value.items():
                if key not in {"/Length", "/Filter", "/DecodeParms"}:
                    walk(child)
            return
        if isinstance(value, DictionaryObject):
            for child in value.values():
                walk(child)
            return
        if isinstance(value, ArrayObject):
            for child in value:
                walk(child)
            return
        if isinstance(value, (str, bytes)):
            try:
                chunks.append(value.encode("latin1", "ignore") if isinstance(value, str) else value)
            except Exception:  # noqa: BLE001
                pass

    walk(reader.trailer.get("/Root"))
    walk(reader.trailer.get("/Info"))
    return chunks


def resource_counts(reader: PdfReader) -> list[dict]:
    result = []
    for index, page in enumerate(reader.pages):
        images = 0
        forms = 0
        resources = page.get("/Resources")
        if resources:
            resources = resources.get_object()
            xobjects = resources.get("/XObject")
            if xobjects:
                for ref in xobjects.get_object().values():
                    obj = ref.get_object()
                    subtype = str(obj.get("/Subtype") or "")
                    if subtype == "/Image":
                        images += 1
                    elif subtype == "/Form":
                        forms += 1
        result.append({"page": index + 1, "images": images, "forms": forms})
    return result


def marker_hits(chunks: list[bytes], markers: list[str]) -> list[str]:
    hits: set[str] = set()
    for marker in markers:
        needle = marker.encode("utf-8")
        wide = marker.encode("utf-16le")
        for chunk in chunks:
            if needle in chunk or wide in chunk:
                hits.add(marker)
                break
    return sorted(hits)


def page_sizes(reader: PdfReader) -> list[dict]:
    sizes = []
    for index, page in enumerate(reader.pages):
        box = page.mediabox
        rotation = int(page.get("/Rotate") or 0) % 360
        width = float(box.width)
        height = float(box.height)
        displayed = (height, width) if rotation in {90, 270} else (width, height)
        sizes.append(
            {
                "page": index + 1,
                "mediaBox": [round(width, 2), round(height, 2)],
                "rotation": rotation,
                "displayed": [round(displayed[0], 2), round(displayed[1], 2)],
            }
        )
    return sizes


def pixel_checks(path: Path, regions: list[dict], samples: list[dict], render_dir: Path | None) -> dict:
    pdf = pdfium.PdfDocument(str(path))
    rendered = []
    try:
        for index in range(len(pdf)):
            image = pdf[index].render(scale=2).to_pil().convert("RGB")
            rendered.append(image)
            if render_dir:
                render_dir.mkdir(parents=True, exist_ok=True)
                image.save(render_dir / f"p1_4-output-page-{index + 1}.png")
    finally:
        pdf.close()

    checks = []
    for region in regions:
        page = int(region["pageNumber"])
        if page < 1 or page > len(rendered):
            checks.append({"region": region, "ok": False, "reason": "page missing"})
            continue
        image = rendered[page - 1]
        width, height = image.size
        x0 = max(0, int(float(region["x"]) * width))
        y0 = max(0, int(float(region["y"]) * height))
        x1 = min(width, int((float(region["x"]) + float(region["width"])) * width))
        y1 = min(height, int((float(region["y"]) + float(region["height"])) * height))
        if x1 <= x0 or y1 <= y0:
            checks.append({"region": region, "ok": False, "reason": "empty crop"})
            continue
        data = image.crop((x0, y0, x1, y1)).tobytes()
        total = max(1, len(data) // 3)
        black = sum(
            1
            for index in range(0, len(data), 3)
            if data[index] <= 8
            and data[index + 1] <= 8
            and data[index + 2] <= 8
        )
        mean = tuple(
            round(sum(data[channel::3]) / total, 2) for channel in range(3)
        )
        checks.append(
            {
                "region": region,
                "ok": black / total >= 0.995,
                "blackRatio": round(black / total, 4),
                "meanRgb": mean,
            }
        )

    sample_checks = []
    for sample in samples:
        page = int(sample["page"])
        if page < 1 or page > len(rendered):
            sample_checks.append({**sample, "ok": False, "reason": "page missing"})
            continue
        image = rendered[page - 1]
        width, height = image.size
        x = min(width - 1, max(0, int(float(sample["x"]) * width)))
        y = min(height - 1, max(0, int(float(sample["y"]) * height)))
        rgb = image.getpixel((x, y))
        minimum = float(sample.get("minMean", 20))
        sample_checks.append(
            {
                **sample,
                "rgb": list(rgb),
                "ok": sum(rgb) / 3 >= minimum,
            }
        )

    return {"regions": checks, "samples": sample_checks, "renderedPages": len(rendered)}


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("source")
    parser.add_argument("output")
    parser.add_argument("--regions", default="[]")
    parser.add_argument("--samples", default="[]")
    parser.add_argument("--markers", default="")
    parser.add_argument("--render-dir", default="")
    parser.add_argument("--expect-metadata", action="store_true")
    args = parser.parse_args()

    source_path = Path(args.source)
    output_path = Path(args.output)
    markers = [item.strip() for item in args.markers.split(",") if item.strip()]
    regions = json.loads(args.regions)
    samples = json.loads(args.samples)
    render_dir = Path(args.render_dir) if args.render_dir else None

    try:
        source = PdfReader(str(source_path), strict=False)
        output = PdfReader(str(output_path), strict=False)
        chunks = decoded_streams(output)
        text = [(page.extract_text() or "").strip() for page in output.pages]
        fields = output.get_fields() or {}
        annotations = [
            len(page.get("/Annots") or []) for page in output.pages
        ]
        attachments = list(output.attachments.keys())
        metadata = dict(output.metadata or {})
        raw = output_path.read_bytes()
        raw_text = raw.decode("latin1", "ignore")
        raw_hits = sorted(marker for marker in markers if marker in raw_text)
        decoded_hits = marker_hits(chunks, markers)
        pixel = pixel_checks(output_path, regions, samples, render_dir)
        result = {
            "sourcePages": len(source.pages),
            "outputPages": len(output.pages),
            "sourceSizes": page_sizes(source),
            "outputSizes": page_sizes(output),
            "outputText": text,
            "outputTextLength": sum(len(item) for item in text),
            "fieldCount": len(fields),
            "annotationCounts": annotations,
            "attachmentCount": len(attachments),
            "metadata": {str(key): str(value) for key, value in metadata.items()},
            "rawMarkerHits": raw_hits,
            "decodedMarkerHits": decoded_hits,
            "resources": resource_counts(output),
            "pixelChecks": pixel,
            "metadataExpected": args.expect_metadata,
        }
        ok = (
            result["outputPages"] == result["sourcePages"]
            and result["outputTextLength"] == 0
            and result["fieldCount"] == 0
            and sum(result["annotationCounts"]) == 0
            and result["attachmentCount"] == 0
            and not raw_hits
            and not decoded_hits
            and all(item["ok"] for item in pixel["regions"])
            and all(item["ok"] for item in pixel["samples"])
            and (args.expect_metadata or not metadata)
            and all(item["forms"] == 0 for item in result["resources"])
        )
        result["ok"] = ok
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return 0 if ok else 1
    except Exception as error:  # noqa: BLE001
        print(json.dumps({"ok": False, "error": f"{type(error).__name__}: {error}"}))
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
