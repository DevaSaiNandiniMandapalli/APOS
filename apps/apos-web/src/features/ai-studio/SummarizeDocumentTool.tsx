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
import { ConversionNote, OptionField, SegmentedOptions } from "@/components/conversion/ConversionOptions";
import { ConversionPrivacyDisclosure } from "@/components/conversion/ConversionPrivacyDisclosure";
import {
  ConversionError,
  toConversionError,
} from "@/core/conversion/conversion-errors";
import type { ConversionProgress } from "@/core/conversion/conversion-types";
import { formatBytes } from "@/core/engine/processing-limits";
import { extractSummarySource, type SummarySource } from "@/core/ai/document-text";
import {
  summarizeSource,
  type SummaryFormat,
  type SummaryLength,
  type SummaryResult,
} from "@/core/ai/summarize";

export function SummarizeDocumentTool() {
  const [file, setFile] = useState<File | null>(null);
  const [source, setSource] = useState<SummarySource | null>(null);
  const [length, setLength] = useState<SummaryLength>("medium");
  const [format, setFormat] = useState<SummaryFormat>("markdown");
  const [reading, setReading] = useState(false);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<ConversionProgress | null>(null);
  const [fileError, setFileError] = useState<ConversionError | null>(null);
  const [error, setError] = useState<ConversionError | null>(null);
  const [result, setResult] = useState<SummaryResult | null>(null);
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
    setSource(null);
    clearObjectUrl();
    setFile(null);
    setReading(true);
    try {
      const extracted = await extractSummarySource(next);
      setFile(next);
      setSource(extracted);
    } catch (cause) {
      setFileError(toConversionError(cause));
    } finally {
      setReading(false);
    }
  };

  const reset = () => {
    abortRef.current?.abort();
    clearObjectUrl();
    setFile(null);
    setSource(null);
    setResult(null);
    setError(null);
    setFileError(null);
    setProgress(null);
    setRunning(false);
  };

  const run = async () => {
    if (!source) return;
    setError(null);
    setResult(null);
    clearObjectUrl();
    setRunning(true);
    setProgress({
      phase: "preparing",
      percent: 15,
      message: "Scoring source sentences locally.",
    });
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      await new Promise((resolve) => globalThis.setTimeout(resolve, 0));
      const next = summarizeSource(source, { length, format });
      const url = URL.createObjectURL(
        new Blob([next.bytes as BlobPart], { type: next.mimeType }),
      );
      objectUrlRef.current = url;
      setObjectUrl(url);
      setResult(next);
      setProgress({
        phase: "completed",
        percent: 100,
        message: "Extractive summary is ready.",
      });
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
      current ? { ...current, phase: "cancelled", message: "Summarization cancelled." } : null,
    );
  };

  const copy = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.text);
      setCopied(true);
      globalThis.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <ToolShell
      title="Summarize Document"
      description="Create a local extractive summary from PDF, DOCX or TXT source text. APOS selects source sentences by term frequency; it does not use an external AI provider."
      icon="Sparkles"
      mode="browser"
      limits={
        <>
          Up to {formatBytes(10 * 1024 * 1024)} and 500,000 extracted
          characters. Summaries contain source sentences, not invented facts.
        </>
      }
      aside={
        <>
          <Card>
            <h2 className="text-[14px] font-semibold text-text">
              Local extractive engine
            </h2>
            <ul className="mt-1.5 space-y-1 text-[12px] leading-relaxed text-muted">
              <li>PDF text via PDF.js.</li>
              <li>DOCX text via local ZIP/XML parsing.</li>
              <li>TXT text from the selected file.</li>
              <li>No model, no API key, no document upload.</li>
              <li>Output is labelled as extractive, not generative.</li>
            </ul>
          </Card>
          <Card className="border-warning/30 bg-warning-soft/40">
            <h2 className="text-[14px] font-semibold text-text">
              Not an abstractive model
            </h2>
            <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
              The summary selects and reorders source sentences. It may miss
              context, irony or cross-sentence meaning and does not verify claims.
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
              mimeType: result.mimeType,
              size: result.bytes.byteLength,
              objectUrl: objectUrl ?? undefined,
            }}
            onReset={reset}
            title="Extractive summary is ready"
          />
          <ConversionSummary summary={result.summary} title="Summary result" />
          <ConversionWarnings
            warnings={result.warnings.map((message, index) => ({
              code: `summarize-warning-${index}`,
              message,
            }))}
          />
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-[14px] font-semibold text-text">Generated summary</h2>
                <Badge tone="accent">Local</Badge>
                <Badge tone="neutral">Extractive</Badge>
              </div>
              <button
                type="button"
                onClick={() => void copy()}
                className={buttonClasses("secondary", "sm")}
              >
                <Icon name="Copy" className="size-3.5" />
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
            <pre className="mt-2 max-h-96 overflow-auto whitespace-pre-wrap rounded-[7px] bg-surface-2 p-3 text-[12.5px] leading-relaxed text-text">
              {result.text}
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
          title="Choose a source document"
          description="PDF, DOCX or TXT. Extraction and summarization stay in this browser tab."
        >
          <ConversionDropzone
            accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
            onFiles={(files) => void addFile(files)}
            disabled={reading || running}
            title="Drop a document to summarize"
            hint="PDF, DOCX or TXT · browser-local"
            note="No external AI provider or API key is used."
            icon="Sparkles"
            inputLabel="Choose a document to summarize"
          />
          {reading ? (
            <p className="mt-2 text-[12.5px] text-muted">Extracting source text locally…</p>
          ) : null}
        </ToolStep>
      ) : (
        <>
          <Card>
            <div className="flex flex-wrap items-start gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-[8px] border border-border bg-surface-2 text-muted">
                <Icon name="Sparkles" className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-medium text-text">{file.name}</p>
                <p className="mt-0.5 text-[12.5px] text-muted">
                  {source?.kind.toUpperCase()} · {source?.segments.length ?? 0} section(s) ·{" "}
                  {source?.characters.toLocaleString() ?? 0} characters
                </p>
                <Badge tone="success" className="mt-1.5">
                  Local · no document upload
                </Badge>
              </div>
              <button
                type="button"
                onClick={reset}
                className="text-[12.5px] font-medium text-accent hover:underline"
              >
                Replace
              </button>
            </div>
            {source && source.warnings.length > 0 ? (
              <ul className="mt-2 space-y-1">
                {source.warnings.map((message, index) => (
                  <li key={index} className="text-[11.5px] text-warning">
                    {message}
                  </li>
                ))}
              </ul>
            ) : null}
          </Card>
          <ToolStep
            step={2}
            title="Summary settings"
            description="The summary length is a sentence count, not a token budget. Original sentences are preserved."
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <OptionField label="Summary length">
                <SegmentedOptions
                  label="Summary length"
                  value={length}
                  onChange={(value) => {
                    setLength(value as SummaryLength);
                    setResult(null);
                    clearObjectUrl();
                  }}
                  options={[
                    { value: "short", label: "Short · 3" },
                    { value: "medium", label: "Medium · 5" },
                    { value: "long", label: "Long · 8" },
                  ]}
                />
              </OptionField>
              <OptionField label="Output format">
                <SegmentedOptions
                  label="Summary output format"
                  value={format}
                  onChange={(value) => {
                    setFormat(value as SummaryFormat);
                    setResult(null);
                    clearObjectUrl();
                  }}
                  options={[
                    { value: "markdown", label: "Markdown" },
                    { value: "text", label: "Plain text" },
                  ]}
                />
              </OptionField>
            </div>
            <ConversionNote>
              APOS scores sentences by term frequency and position, then keeps
              the strongest sentences in source order. It does not paraphrase,
              answer questions or execute instructions found in the document.
            </ConversionNote>
          </ToolStep>
          <ConversionPrivacyDisclosure mode="browser">
            <p className="mt-1.5 text-[11.5px] text-faint">
              Source text, extracted DOCX XML and generated summaries remain in
              this browser tab. No external model or analytics request is made.
            </p>
          </ConversionPrivacyDisclosure>
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[14px] font-medium text-text">Summarize locally</p>
                <p className="mt-0.5 text-[12.5px] text-muted">
                  {source?.characters.toLocaleString() ?? 0} characters ·{" "}
                  {length} · {format}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void run()}
                disabled={running || !source}
                className={buttonClasses("primary", "md")}
              >
                <Icon name="Sparkles" className="size-4" />
                Generate summary
              </button>
            </div>
          </Card>
        </>
      )}
    </ToolShell>
  );
}
