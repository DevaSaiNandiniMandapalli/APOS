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
import { ConversionWarnings } from "@/components/conversion/ConversionWarnings";
import {
  ConversionError,
  toConversionError,
} from "@/core/conversion/conversion-errors";
import type { ConversionProgress } from "@/core/conversion/conversion-types";
import { formatBytes } from "@/core/engine/processing-limits";
import {
  inspectPdfOnLocalService,
  type PdfInspectionResult,
} from "@/core/inspector/inspector-client";

function numberValue(value: unknown): number {
  return typeof value === "number" ? value : 0;
}

export function PdfInspectorTool() {
  const [file, setFile] = useState<File | null>(null);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<ConversionProgress | null>(null);
  const [fileError, setFileError] = useState<ConversionError | null>(null);
  const [error, setError] = useState<ConversionError | null>(null);
  const [result, setResult] = useState<PdfInspectionResult | null>(null);
  const [json, setJson] = useState("");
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
    setJson("");
    clearObjectUrl();
    setFile(null);
    try {
      if (!/\.pdf$/i.test(next.name)) {
        throw new ConversionError("unsupported-format", "Choose a PDF file.");
      }
      if (next.size > 50 * 1024 * 1024) {
        throw new ConversionError("file-too-large", "PDF Inspector accepts files up to 50 MB.");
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
    setJson("");
    setError(null);
    setFileError(null);
    setProgress(null);
    setRunning(false);
  };

  const run = async () => {
    if (!file) return;
    setError(null);
    setResult(null);
    setJson("");
    clearObjectUrl();
    setRunning(true);
    setProgress({ phase: "preparing", percent: 5, message: "Uploading to the local inspector." });
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      setProgress({
        phase: "processing",
        percent: 55,
        message: "Inspecting PDF structure locally.",
      });
      const next = await inspectPdfOnLocalService(file, controller.signal);
      const text = JSON.stringify(next, null, 2);
      const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
      objectUrlRef.current = url;
      setObjectUrl(url);
      setJson(text);
      setResult(next);
      setProgress({ phase: "completed", percent: 100, message: "Inspection complete." });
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
      current ? { ...current, phase: "cancelled", message: "Inspection cancelled." } : null,
    );
  };

  const copy = async () => {
    if (!json) return;
    try {
      await navigator.clipboard.writeText(json);
      setCopied(true);
      globalThis.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  const inspection = result?.inspection;

  return (
    <ToolShell
      title="PDF Inspector"
      description="Inspect PDF structure, fonts, images, forms, attachments and encryption with the APOS online conversion service — without dumping document text."
      icon="FileSearch"
      mode="local-service"
      limits={
        <>
          Up to {formatBytes(50 * 1024 * 1024)}. Structural metadata only; the
          inspector does not extract or return document text.
        </>
      }
      aside={
        <>
          <Card>
            <h2 className="text-[14px] font-semibold text-text">Inspection fields</h2>
            <ul className="mt-1.5 space-y-1 text-[12px] leading-relaxed text-muted">
              <li>PDF version, page count and page sizes.</li>
              <li>Encryption method, revision and key length.</li>
              <li>Font names, subtypes and embedding state.</li>
              <li>Image dimensions and filters.</li>
              <li>Forms, annotations, attachments and outlines.</li>
              <li>JavaScript presence without execution.</li>
            </ul>
          </Card>
          <Card className="border-warning/30 bg-warning-soft/40">
            <h2 className="text-[14px] font-semibold text-text">No content dump</h2>
            <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
              Page text and raw object contents are deliberately not returned.
              This is a structural inspection, not a content export.
            </p>
          </Card>
        </>
      }
    >
      {result && inspection ? (
        <>
          <ConversionDownload
            output={{
              name: `${file?.name.replace(/\.pdf$/i, "") ?? "document"}-inspection.json`,
              mimeType: "application/json",
              size: new TextEncoder().encode(json).byteLength,
              objectUrl: objectUrl ?? undefined,
            }}
            onReset={reset}
            title="Inspection JSON is ready"
          />
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              ["Pages", numberValue(inspection.pages)],
              ["Fonts", (inspection.fonts as unknown[] | undefined)?.length ?? 0],
              ["Images", (inspection.images as unknown[] | undefined)?.length ?? 0],
              ["Forms", numberValue(inspection.formFields)],
              ["Attachments", numberValue(inspection.attachments)],
              ["Outlines", numberValue(inspection.outlines)],
              ["Xref entries", numberValue(inspection.xrefEntries)],
              ["JavaScript", inspection.hasJavaScript ? "present" : "none"],
            ].map(([label, value]) => (
              <Card key={label}>
                <p className="text-[11.5px] text-faint">{label}</p>
                <p className="mt-0.5 text-[14px] font-semibold text-text">{String(value)}</p>
              </Card>
            ))}
          </div>
          <ConversionWarnings warnings={result.warnings} />
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-[14px] font-semibold text-text">Inspection JSON</h2>
                <Badge tone={inspection.encrypted ? "warning" : "success"}>
                  {inspection.encrypted ? "Encrypted" : "Unencrypted"}
                </Badge>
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
            <pre className="mt-2 max-h-96 overflow-auto rounded-[7px] bg-surface-2 p-3 text-[11.5px] leading-relaxed text-text">
              {json.slice(0, 30_000)}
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
          description="The PDF is inspected by pypdf inside the APOS online conversion service."
        >
          <ConversionDropzone
            accept=".pdf,application/pdf"
            onFiles={(files) => void addFile(files)}
            disabled={running}
            title="Drop a PDF to inspect"
            hint="PDF only · APOS online conversion service"
            note="Structural metadata only; no document text is returned."
            icon="FileSearch"
            inputLabel="Choose a PDF to inspect"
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
                  {formatBytes(file.size)} · PDF · local structural inspection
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
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[14px] font-medium text-text">Inspect PDF structure</p>
                <p className="mt-0.5 text-[12.5px] text-muted">
                  pypdf 7.1.1 · no text extraction · single request
                </p>
              </div>
              <button
                type="button"
                onClick={() => void run()}
                disabled={running}
                className={buttonClasses("primary", "md")}
              >
                <Icon name="FileSearch" className="size-4" />
                Inspect PDF
              </button>
            </div>
          </Card>
        </>
      )}
    </ToolShell>
  );
}
