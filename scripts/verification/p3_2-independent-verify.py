#!/usr/bin/env python3
"""Independent verification for APOS P3.2A Markdown output.

Uses pdfplumber/pypdf (not PDF.js) to inspect the source and compare tokens with
the downloaded Markdown. This is a verification aid, not a claim of exact layout
equivalence.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
from collections import Counter
from pathlib import Path

import pdfplumber
from pypdf import PdfReader


def normalize_markdown(markdown: str) -> str:
    text = re.sub(r"<!--.*?-->", " ", markdown, flags=re.S)
    text = re.sub(r"!?\[([^\]]*)\]\([^)]*\)", r"\1", text)
    text = re.sub(r"(?m)^\s*\|?(\s*:?-+:?\s*\|)+\s*$", " ", text)
    text = text.replace("|", " ")
    text = re.sub(r"(?m)^\s{0,3}#{1,6}\s*", "", text)
    text = re.sub(r"(?m)^\s*(?:[-*+]|\d+\.)\s+", "", text)
    text = re.sub(r"\\(.)", r"\1", text)
    text = text.replace("&lt;", "<").replace("&gt;", ">").replace("&amp;", "&")
    return re.sub(r"\s+", " ", text).strip()


def tokens(text: str) -> list[str]:
    return re.findall(r"[^\W_]+", text, flags=re.UNICODE)


def unsafe_markdown(markdown: str) -> list[str]:
    issues: list[str] = []
    if re.search(r"<script|<iframe|<object|<embed|onerror\s*=|onload\s*=", markdown, re.I):
        issues.append("raw-html")
    if re.search(r"(^|[^\\])\]\((?:javascript|data|file|vbscript):", markdown, re.I):
        issues.append("unsafe-link")
    return issues


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("pdf")
    parser.add_argument("markdown")
    parser.add_argument("--min-recall", type=float, default=0.95)
    parser.add_argument("--json-out")
    args = parser.parse_args()

    pdf_path = Path(args.pdf)
    markdown_path = Path(args.markdown)
    source = pdf_path.read_bytes()
    markdown = markdown_path.read_text(encoding="utf-8")
    source_hash = hashlib.sha256(source).hexdigest()

    with pdfplumber.open(str(pdf_path)) as pdf:
        page_texts = [(page.extract_text() or "") for page in pdf.pages]
        page_count = len(pdf.pages)
        table_cells: list[str] = []
        for page in pdf.pages:
            for table in page.extract_tables() or []:
                for row in table:
                    for cell in row:
                        if cell:
                            table_cells.append(str(cell).strip())

    reader = PdfReader(str(pdf_path))
    if reader.is_encrypted:
        raise SystemExit("encrypted PDF cannot be independently verified without a password")

    source_text = "\n".join(page_texts)
    source_text = re.sub(r"\(cid:\d+\)", " ", source_text)
    source_text = re.sub(r"(?m)^\s*(?:[-*+]|\d+\.)\s+", "", source_text)
    normalized_md = normalize_markdown(markdown)
    source_tokens = tokens(source_text)
    md_tokens = tokens(normalized_md)
    source_counter = Counter(source_tokens)
    md_counter = Counter(md_tokens)
    matched = sum(min(count, md_counter[token]) for token, count in source_counter.items())
    recall = matched / max(1, len(source_tokens))
    missing = [
        token
        for token, count in source_counter.items()
        if md_counter[token] < count
    ][:20]

    page_markers = [int(value) for value in re.findall(r"apos:page\s+(\d+)", markdown)]
    table_tokens_found = 0
    for cell in table_cells:
        cell_tokens = tokens(cell)
        if cell_tokens and all(token in md_counter for token in cell_tokens):
            table_tokens_found += 1

    issues = unsafe_markdown(markdown)
    checks = {
        "pagesMatch": len(page_markers) == page_count if page_markers else True,
        "pageMarkers": page_markers,
        "recall": round(recall, 4),
        "unsafe": issues,
        "tableCellsDetected": len(table_cells),
        "tableCellsFound": table_tokens_found,
        "sourceHash": source_hash,
        "sourceChars": len(source_text),
        "markdownChars": len(markdown),
    }
    passed = recall >= args.min_recall and not issues
    result = {
        "pdf": pdf_path.name,
        "markdown": markdown_path.name,
        "pageCount": page_count,
        "tokenRecall": round(recall, 4),
        "missingTokens": missing,
        "checks": checks,
        "passed": passed,
    }
    print(json.dumps(result, ensure_ascii=False, indent=2))
    if args.json_out:
        Path(args.json_out).write_text(
            json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8"
        )
    return 0 if passed else 1


if __name__ == "__main__":
    raise SystemExit(main())
