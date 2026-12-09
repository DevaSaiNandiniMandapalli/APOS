#!/usr/bin/env node
/**
 * PDF functionality smoke test for the acquired projects.
 *
 * Exercises real operations against the locally running services using
 * generated fixtures. Never touches user documents.
 *
 * Usage: node scripts/verification/pdf-smoke.mjs
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const FIXTURES = path.join(ROOT, ".apos", "fixtures");
const OUT = path.join(FIXTURES, "out");
const REPORT = path.join(ROOT, "docs", "verification", "pdf-smoke-results.json");

const PASSWORD = "apos-test-123";

const S_PDF = "http://127.0.0.1:4000";
const PDF_MASTER = "http://127.0.0.1:5176";
const PDF_TOOLKIT = "http://127.0.0.1:5177";

const results = [];

function record(project, operation, status, detail, extra = {}) {
  results.push({ project, operation, status, detail, ...extra });
  const mark =
    status === "pass"
      ? "PASS"
      : status === "skip"
        ? "SKIP"
        : status === "blocked"
          ? "BLOCKED"
          : "FAIL";
  console.log(`  [${mark}] ${project} / ${operation} - ${detail}`);
}

function fixture(name) {
  return readFileSync(path.join(FIXTURES, name));
}

function filePart(name, type) {
  return new File([fixture(name)], name, { type });
}

function save(name, buffer) {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(path.join(OUT, name), buffer);
}

async function timed(fn) {
  const started = Date.now();
  const value = await fn();
  return { value, ms: Date.now() - started };
}

async function expectPdf(response, label) {
  const type = response.headers.get("content-type") ?? "";
  const buffer = Buffer.from(await response.arrayBuffer());
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${buffer.toString("utf8").slice(0, 200)}`);
  }
  if (!buffer.subarray(0, 5).toString("latin1").startsWith("%PDF")) {
    throw new Error(`not a PDF (content-type ${type})`);
  }
  save(label, buffer);
  return buffer.length;
}

async function sPdfTests() {
  console.log("\nS-PDF (Express API on 4000)");

  try {
    const form = new FormData();
    form.append("file", filePart("sample-3page.pdf", "application/pdf"));
    const { value, ms } = await timed(async () => {
      const response = await fetch(`${S_PDF}/api/pdf/info`, { method: "POST", body: form });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json();
    });
    const pages =
      value.pageCount ??
      value.info?.pages ??
      (Array.isArray(value.pages) ? value.pages.length : value.pages);
    record(
      "S-PDF",
      "PDF info",
      pages === 3 ? "pass" : "fail",
      pages === 3 ? `3 pages reported in ${ms} ms` : `unexpected payload: ${JSON.stringify(value).slice(0, 160)}`,
    );
  } catch (error) {
    record("S-PDF", "PDF info", "fail", error.message);
  }

  try {
    const form = new FormData();
    form.append("files", filePart("sample-3page.pdf", "application/pdf"));
    form.append(
      "plan",
      JSON.stringify([
        { fileIndex: 0, pageIndex: 0 },
        { fileIndex: 0, pageIndex: 2 },
      ]),
    );
    const { value, ms } = await timed(async () => {
      const response = await fetch(`${S_PDF}/api/pdf/organize`, { method: "POST", body: form });
      return expectPdf(response, "s-pdf-organized.pdf");
    });
    record("S-PDF", "Organize / extract", "pass", `2-page PDF, ${value} bytes, ${ms} ms`);
  } catch (error) {
    record("S-PDF", "Organize / extract", "fail", error.message);
  }

  try {
    const form = new FormData();
    form.append("file", filePart("sample-3page.pdf", "application/pdf"));
    form.append("ranges", "1,2-3");
    const { value, ms } = await timed(async () => {
      const response = await fetch(`${S_PDF}/api/pdf/split`, { method: "POST", body: form });
      const buffer = Buffer.from(await response.arrayBuffer());
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      if (buffer.subarray(0, 2).toString("latin1") !== "PK") throw new Error("not a ZIP");
      save("s-pdf-split.zip", buffer);
      return buffer.length;
    });
    record("S-PDF", "Split", "pass", `ZIP archive, ${value} bytes, ${ms} ms`);
  } catch (error) {
    record("S-PDF", "Split", "fail", error.message);
  }

  try {
    const form = new FormData();
    form.append("file", filePart("sample-3page.pdf", "application/pdf"));
    form.append("text", "APOS TEST");
    const { value, ms } = await timed(async () => {
      const response = await fetch(`${S_PDF}/api/pdf/watermark`, { method: "POST", body: form });
      return expectPdf(response, "s-pdf-watermarked.pdf");
    });
    record("S-PDF", "Watermark", "pass", `${value} bytes, ${ms} ms`);
  } catch (error) {
    record("S-PDF", "Watermark", "fail", error.message);
  }

  try {
    const form = new FormData();
    form.append("file", filePart("sample-3page.pdf", "application/pdf"));
    const { value, ms } = await timed(async () => {
      const response = await fetch(`${S_PDF}/api/pdf/page-numbers`, { method: "POST", body: form });
      return expectPdf(response, "s-pdf-numbered.pdf");
    });
    record("S-PDF", "Page numbers", "pass", `${value} bytes, ${ms} ms`);
  } catch (error) {
    record("S-PDF", "Page numbers", "fail", error.message);
  }

  try {
    const form = new FormData();
    form.append("files", filePart("sample.png", "image/png"));
    const { value, ms } = await timed(async () => {
      const response = await fetch(`${S_PDF}/api/pdf/images-to-pdf`, { method: "POST", body: form });
      return expectPdf(response, "s-pdf-images.pdf");
    });
    record("S-PDF", "Images to PDF", "pass", `${value} bytes, ${ms} ms`);
  } catch (error) {
    record("S-PDF", "Images to PDF", "fail", error.message);
  }

  try {
    const form = new FormData();
    form.append("file", filePart("sample-3page.pdf", "application/pdf"));
    form.append("page", "0");
    const { value, ms } = await timed(async () => {
      const response = await fetch(`${S_PDF}/api/pdf/content`, { method: "POST", body: form });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json();
    });
    record(
      "S-PDF",
      "Read page content",
      "pass",
      `${Array.isArray(value.elements) ? value.elements.length : "content"} object(s), ${ms} ms`,
    );
  } catch (error) {
    record("S-PDF", "Read page content", "fail", error.message);
  }

  try {
    const form = new FormData();
    form.append("file", filePart("sample-3page.pdf", "application/pdf"));
    form.append(
      "objects",
      JSON.stringify([
        { type: "text", page: 0, x: 40, y: 40, text: "APOS TEST", size: 18 },
      ]),
    );
    const { value, ms } = await timed(async () => {
      const response = await fetch(`${S_PDF}/api/pdf/edit`, { method: "POST", body: form });
      return expectPdf(response, "s-pdf-edited.pdf");
    });
    record("S-PDF", "Edit / annotate", "pass", `${value} bytes, ${ms} ms`);
  } catch (error) {
    record("S-PDF", "Edit / annotate", "fail", error.message);
  }
}

async function sPdfConverterTests() {
  console.log("\nS-PDF converter (FastAPI on 8001 via Express proxy)");

  try {
    const form = new FormData();
    form.append("file", filePart("sample-3page.pdf", "application/pdf"));
    const { value, ms } = await timed(async () => {
      const response = await fetch(`${S_PDF}/api/convert/pdf-to-word`, { method: "POST", body: form });
      const buffer = Buffer.from(await response.arrayBuffer());
      if (!response.ok) throw new Error(`HTTP ${response.status}: ${buffer.toString("utf8").slice(0, 160)}`);
      if (buffer.subarray(0, 2).toString("latin1") !== "PK") throw new Error("not a DOCX/ZIP");
      save("s-pdf-converted.docx", buffer);
      return buffer.length;
    });
    record("S-PDF", "PDF to Word (converter)", "pass", `DOCX, ${value} bytes, ${ms} ms`);
  } catch (error) {
    record("S-PDF", "PDF to Word (converter)", "fail", error.message);
  }

  try {
    const form = new FormData();
    form.append("file", filePart("sample-3page.pdf", "application/pdf"));
    form.append("dpi", "100");
    const { value, ms } = await timed(async () => {
      const response = await fetch(`${S_PDF}/api/convert/pdf-to-images`, { method: "POST", body: form });
      const buffer = Buffer.from(await response.arrayBuffer());
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      if (buffer.subarray(0, 2).toString("latin1") !== "PK") throw new Error("not a ZIP");
      save("s-pdf-converted-images.zip", buffer);
      return buffer.length;
    });
    record("S-PDF", "PDF to images (converter)", "pass", `ZIP, ${value} bytes, ${ms} ms`);
  } catch (error) {
    record("S-PDF", "PDF to images (converter)", "fail", error.message);
  }

  try {
    const form = new FormData();
    form.append("file", filePart("sample-3page.pdf", "application/pdf"));
    form.append("level", "medium");
    const { value, ms } = await timed(async () => {
      const response = await fetch(`${S_PDF}/api/convert/compress`, { method: "POST", body: form });
      return expectPdf(response, "s-pdf-compressed.pdf");
    });
    record("S-PDF", "Compress (converter)", "pass", `${value} bytes, ${ms} ms`);
  } catch (error) {
    record("S-PDF", "Compress (converter)", "fail", error.message);
  }

  try {
    const form = new FormData();
    form.append("file", new File([Buffer.from("dummy")], "test.docx", {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    }));
    const response = await fetch(`${S_PDF}/api/convert/word-to-pdf`, { method: "POST", body: form });
    const body = await response.text();
    if (response.status === 503 && /LibreOffice/i.test(body)) {
      record("S-PDF", "Word to PDF (converter)", "blocked", "requires LibreOffice");
    } else {
      record("S-PDF", "Word to PDF (converter)", "fail", `unexpected HTTP ${response.status}: ${body.slice(0, 120)}`);
    }
  } catch (error) {
    record("S-PDF", "Word to PDF (converter)", "fail", error.message);
  }
}

async function pdfMasterUpload(names, type = "application/pdf") {
  const form = new FormData();
  for (const name of names) {
    form.append("files", filePart(name, type));
  }
  const response = await fetch(`${PDF_MASTER}/api/upload`, { method: "POST", body: form });
  if (!response.ok) throw new Error(`upload HTTP ${response.status}`);
  const payload = await response.json();
  return payload.files.map((file) => file.id);
}

async function pdfMasterRun(tool, ids, options = {}) {
  const form = new FormData();
  form.append("payload", JSON.stringify({ files: ids, options }));
  const response = await fetch(`${PDF_MASTER}/api/run/${tool}`, { method: "POST", body: form });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${payload.error ?? "unknown error"}`);
  }
  const outputs = payload.outputs ?? payload.files ?? [];
  if (!Array.isArray(outputs) || outputs.length === 0) {
    throw new Error(`no outputs: ${JSON.stringify(payload).slice(0, 160)}`);
  }
  return outputs;
}

async function pdfMasterTests() {
  console.log("\nPDF Master (FastAPI on 5176)");

  let ids;
  try {
    ids = await pdfMasterUpload(["sample-3page.pdf", "sample-2page.pdf"]);
    record("PDF Master", "Upload", "pass", `${ids.length} files registered`);
  } catch (error) {
    record("PDF Master", "Upload", "fail", error.message);
    return;
  }

  const cases = [
    ["merge", [ids[0], ids[1]], {}, "Merge"],
    ["split", [ids[0]], { mode: "every", every: 1 }, "Split"],
    ["remove_pages", [ids[0]], { pages: "2" }, "Remove pages"],
    [
      "organize",
      [ids[0]],
      { order: [{ page: 2, rotation: 90 }, { page: 0, rotation: 0 }] },
      "Organize pages",
    ],
    ["rotate", [ids[0]], { angle: 90, apply: "all" }, "Rotate"],
    ["compress", [ids[0]], { level: "recommended" }, "Compress", "blocked", "requires Ghostscript"],
    ["repair", [ids[0]], {}, "Repair"],
    ["pdf_to_images", [ids[0]], { format: "jpg", dpi: 100, pages: "" }, "PDF to images"],
    ["pdf_to_text", [ids[0]], {}, "PDF to text"],
    ["pdf_to_markdown", [ids[0]], {}, "PDF to Markdown"],
    ["pdf_to_word", [ids[0]], {}, "PDF to Word"],
    ["pdf_to_excel", [ids[0]], {}, "PDF to Excel"],
    ["pdf_to_pptx", [ids[0]], {}, "PDF to PowerPoint"],
    ["page_numbers", [ids[0]], {}, "Page numbers"],
    ["watermark", [ids[0]], { mode: "text", text: "APOS TEST" }, "Watermark"],
    ["metadata", [ids[0]], { title: "APOS smoke test" }, "Metadata"],
    ["flatten", [ids[0]], {}, "Flatten"],
    ["compare", [ids[0], ids[1]], {}, "Compare"],
    ["protect", [ids[0]], { password: PASSWORD }, "Protect"],
  ];

  for (const [tool, fileIds, options, label, expected, reason] of cases) {
    try {
      const { value, ms } = await timed(() => pdfMasterRun(tool, fileIds, options));
      const names = value.map((item) => item.name).join(", ");
      record("PDF Master", label, "pass", `${value.length} output(s) [${names}], ${ms} ms`);
    } catch (error) {
      if (expected === "blocked" && /Ghostscript|LibreOffice|Tesseract|not found|not installed/i.test(error.message)) {
        record("PDF Master", label, "blocked", reason ?? error.message);
      } else {
        record("PDF Master", label, "fail", error.message);
      }
    }
  }

  try {
    const [imageId] = await pdfMasterUpload(["sample.png"], "image/png");
    const { value, ms } = await timed(() =>
      pdfMasterRun("images_to_pdf", [imageId], {
        page_size: "A4",
        orientation: "portrait",
        margin: 10,
        merge: true,
      }),
    );
    record("PDF Master", "Images to PDF", "pass", `${value.length} output(s), ${ms} ms`);
  } catch (error) {
    record("PDF Master", "Images to PDF", "fail", error.message);
  }

  try {
    const [protectedId] = await pdfMasterUpload(["sample-protected.pdf"]);
    const { value, ms } = await timed(() =>
      pdfMasterRun("unlock", [protectedId], { password: PASSWORD }),
    );
    record("PDF Master", "Unlock", "pass", `${value.length} output(s), ${ms} ms`);
  } catch (error) {
    record("PDF Master", "Unlock", "fail", error.message);
  }
}

async function toolkitJob(operation, names, params = {}) {
  const form = new FormData();
  for (const name of names) {
    form.append("file", filePart(name, "application/pdf"));
  }
  form.append("operation", operation);
  form.append("params", JSON.stringify(params));

  const response = await fetch(`${PDF_TOOLKIT}/api/jobs`, { method: "POST", body: form });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${payload.error ?? ""}`);
  const jobId = payload.jobId;
  if (!jobId) throw new Error("no jobId returned");

  // Read the SSE stream until a terminal event.
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 60_000);
  try {
    const stream = await fetch(`${PDF_TOOLKIT}/api/jobs/${jobId}/events`, {
      signal: controller.signal,
    });
    if (!stream.ok || !stream.body) throw new Error(`events HTTP ${stream.status}`);
    const reader = stream.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const events = buffer.split("\n\n");
      buffer = events.pop() ?? "";
      for (const block of events) {
        const dataLine = block
          .split("\n")
          .find((line) => line.startsWith("data:"));
        if (!dataLine) continue;
        let event;
        try {
          event = JSON.parse(dataLine.slice(5).trim());
        } catch {
          continue;
        }
        if (event.stage === "done") return event;
        if (event.stage === "error") throw new Error(event.message ?? "job failed");
      }
    }
    throw new Error("stream ended without a terminal event");
  } finally {
    clearTimeout(timeout);
    controller.abort();
  }
}

async function toolkitTests() {
  console.log("\nPDF Toolkit (Go binary on 5177)");

  const cases = [
    ["merge", ["sample-3page.pdf", "sample-2page.pdf"], {}, "Merge"],
    ["split", ["sample-3page.pdf"], { span: 1 }, "Split"],
    ["compress", ["sample-3page.pdf"], {}, "Compress"],
    ["protect", ["sample-3page.pdf"], { password: PASSWORD }, "Protect"],
    ["unprotect", ["sample-protected.pdf"], { password: PASSWORD }, "Unprotect"],
    [
      "export",
      ["sample-3page.pdf"],
      { ops: [{ sourcePage: 1, rotate: 90 }, { sourcePage: 3, rotate: 0 }] },
      "Rotate / reorder",
    ],
  ];

  for (const [operation, names, params, label] of cases) {
    try {
      const { value, ms } = await timed(() => toolkitJob(operation, names, params));
      record("PDF Toolkit", label, "pass", `${value.filename ?? "output"}, ${ms} ms`);
    } catch (error) {
      record("PDF Toolkit", label, "fail", error.message);
    }
  }
}

async function main() {
  console.log("APOS PDF functionality smoke test");
  console.log(`fixtures: ${path.relative(ROOT, FIXTURES)}`);

  await sPdfTests();
  await sPdfConverterTests();
  await pdfMasterTests();
  await toolkitTests();

  const summary = {
    generatedAt: new Date().toISOString(),
    total: results.length,
    passed: results.filter((item) => item.status === "pass").length,
    failed: results.filter((item) => item.status === "fail").length,
    skipped: results.filter((item) => item.status === "skip").length,
    blocked: results.filter((item) => item.status === "blocked").length,
    results,
  };

  mkdirSync(path.dirname(REPORT), { recursive: true });
  writeFileSync(REPORT, JSON.stringify(summary, null, 2), "utf8");

  console.log(
    `\n${summary.passed}/${summary.total} passed, ${summary.failed} failed, ${summary.blocked} blocked, ${summary.skipped} skipped. Report: ${path.relative(ROOT, REPORT)}`,
  );
  process.exit(summary.failed > 0 ? 1 : 0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
