import { useEffect, useRef, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Icon } from "@/components/ui/Icon";
import { buttonClasses } from "@/components/ui/Button";
import { ToolShell, ToolStep } from "@/components/processing/ToolShell";
import { ConversionDropzone } from "@/components/conversion/ConversionDropzone";
import { ConversionDownload } from "@/components/conversion/ConversionDownload";
import { ConversionErrorPanel } from "@/components/conversion/ConversionError";
import { ConversionProgressPanel } from "@/components/conversion/ConversionProgress";
import { ConversionSummary } from "@/components/conversion/ConversionSummary";
import { ConversionWarnings } from "@/components/conversion/ConversionWarnings";
import { ConversionPrivacyDisclosure } from "@/components/conversion/ConversionPrivacyDisclosure";
import {
  ConversionError,
  toConversionError,
} from "@/core/conversion/conversion-errors";
import type { ConversionProgress } from "@/core/conversion/conversion-types";
import { formatBytes } from "@/core/engine/processing-limits";
import { pdfToJson, type PdfJsonResult } from "@/core/developer/pdf-to-json";

export function PdfToJsonTool() {
  const [file, setFile] = useState<File | null>(null);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<ConversionProgress | null>(null);
  const [fileError, setFileError] = useState<ConversionError | null>(null);
  const [error, setError] = useState<ConversionError | null>(null);
  const [result, setResult] = useState<PdfJsonResult | null>(null);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  const clearObjectUrl = () => {
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    objectUrlRef.current = null;
    setObjectUrl(null);
  };
  useEffect(
    () => () => {
      abortRef.current?.abort();
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    },
    [],
  );

  const addFile = async (files: File[]) => {
    const next = files[0];
    if (!next) return;
    setFileError(null);
    setError(null);
    setResult(null);
    clearObjectUrl();
    setFile(null);
    try {
      if (!/\.pdf$/i.test(next.name)) {
        throw new ConversionError("unsupported-format", "Choose a PDF file.");
      }
      if (next.size > 50 * 1024 * 1024) {
        throw new ConversionError("file-too-large", "PDF to JSON accepts files up to 50 MB.");
      }
      const head = new Uint8Array(await next.slice(0, 5).arrayBuffer());
      if (String.fromCharCode(...head) !== "%PDF-") {
        throw new ConversionError("invalid-signature", "This file is not a signed PDF.");
      }
      setFile(next);
    } catch (cause) {
      setFileError(toConversionError(cause));
    }
  };

  const reset = () => {
    abortRef.current?.abort();
    clearObjectUrl();
    setFile(null);
    setResult(null);
    setError(null);
    setFileError(null);
    setProgress(null);
    setRunning(false);
  };

  const run = async () => {
    if (!file) return;
    setError(null);
    setResult(null);
    clearObjectUrl();
    setRunning(true);
    setProgress({ phase: "preparing", percent: 2, message: "Preparing the JSON export." });
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const next = await pdfToJson(file, {
        signal: controller.signal,
        onProgress: setProgress,
      });
      const url = URL.createObjectURL(
        new Blob([next.bytes as BlobPart], { type: "application/json" }),
      );
      objectUrlRef.current = url;
      setObjectUrl(url);
      setResult(next);
    } catch (cause) {
      setError(toConversionError(cause));
    } finally {
      if (!controller.signal.aborted) setRunning(false);
      abortRef.current = null;
    }
  };

  const cancel = () => {
    abortRef.current?.abort();
    setRunning(false);
    setProgress((current) =>
      current ? { ...current, phase: "cancelled", message: "JSON export cancelled." } : null,
    );
  };

  const copy = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.json);
      setCopied(true);
      globalThis.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <ToolShell
      title="PDF to JSON"
      description="Export PDF metadata, page dimensions and positioned text items as structured JSON. The schema is versioned and runs entirely in the browser."
      icon="Code2"
      mode="browser"
      limits={
        <>
          Up to {formatBytes(50 * 1024 * 1024)}, 300 pages and 100,000 text
          items. JSON output is capped at 10 MB.
        </>
      }
      aside={
        <>
          <Card>
            <h2 className="text-[14px] font-semibold text-text">What the JSON contains</h2>
            <ul className="mt-1.5 space-y-1 text-[12px] leading-relaxed text-muted">
              <li>Schema version and source name.</li>
              <li>PDF.js metadata object.</li>
              <li>Page width, height and rotation.</li>
              <li>Text items with position, size and font name.</li>
              <li>No PDF object dump or raw content streams.</li>
            </ul>
          </Card>
          <Card className="border-warning/30 bg-warning-soft/40">
            <h2 className="text-[14px] font-semibold text-text">Coordinate caveat</h2>
            <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
              Positions are PDF.js text-item coordinates, not a semantic reading
              order or a reconstructed layout tree. Encrypted PDFs must be
              unlocked first.
            </p>
          </Card>
        </>
      }
    >
      {result ? (
        <>
          <ConversionDownload
            output={{
              name: result.name,
              mimeType: "application/json",
              size: result.bytes.byteLength,
              objectUrl: objectUrl ?? undefined,
            }}
            onReset={reset}
            title="PDF JSON is ready"
          />
          <ConversionSummary summary={result.summary} title="JSON export result" />
          <ConversionWarnings
            warnings={result.warnings.map((message, index) => ({
              code: `json-warning-${index}`,
              message,
            }))}
          />
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-[14px] font-semibold text-text">JSON preview</h2>
                <Badge tone="neutral">schema v1</Badge>
              </div>
              <button
                type="button"
                onClick={() => void copy()}
                className={buttonClasses("secondary", "sm")}
              >
                <Icon name="Copy" className="size-3.5" />
                {copied ? "Copied" : "Copy JSON"}
              </button>
            </div>
            <pre className="mt-2 max-h-80 overflow-auto rounded-[7px] bg-surface-2 p-3 text-[11.5px] leading-relaxed text-text">
              {result.json.slice(0, 20_000)}
            </pre>
          </Card>
        </>
      ) : null}
      {fileError ? <ConversionErrorPanel error={fileError} /> : null}
      {error ? <ConversionErrorPanel error={error} /> : null}
      {running && progress ? (
        <ConversionProgressPanel progress={progress} onCancel={cancel} />
      ) : null}
      {!file ? (
        <ToolStep
          step={1}
          title="Choose a PDF"
          description="The PDF is parsed by the bundled PDF.js worker in this tab."
        >
          <ConversionDropzone
            accept=".pdf,application/pdf"
            onFiles={(files) => void addFile(files)}
            disabled={running}
            title="Drop a PDF to export JSON"
            hint="PDF only · browser-local"
            note="No upload, no raw object dump."
            icon="Code2"
            inputLabel="Choose a PDF to export JSON"
          />
        </ToolStep>
      ) : (
        <>
          <Card>
            <div className="flex flex-wrap items-start gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-[8px] border border-border bg-surface-2 text-muted">
                <Icon name="FileText" className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-medium text-text">{file.name}</p>
                <p className="mt-0.5 text-[12.5px] text-muted">
                  {formatBytes(file.size)} · PDF · JSON export
                </p>
              </div>
              <button
                type="button"
                onClick={reset}
                className="text-[12.5px] font-medium text-accent hover:underline"
              >
                Replace
              </button>
            </div>
          </Card>
          <ConversionPrivacyDisclosure mode="browser">
            <p className="mt-1.5 text-[11.5px] text-faint">
              PDF metadata and text items are serialized in this tab. No PDF
              bytes or JSON leave the browser.
            </p>
          </ConversionPrivacyDisclosure>
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[14px] font-medium text-text">Export structured JSON</p>
                <p className="mt-0.5 text-[12.5px] text-muted">
                  source unchanged · browser-local · schema v1
                </p>
              </div>
              <button
                type="button"
                onClick={() => void run()}
                disabled={running}
                className={buttonClasses("primary", "md")}
              >
                <Icon name="Code2" className="size-4" />
                Export JSON
              </button>
            </div>
          </Card>
        </>
      )}
    </ToolShell>
  );
}
