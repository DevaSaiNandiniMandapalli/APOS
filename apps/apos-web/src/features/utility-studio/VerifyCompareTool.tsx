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
import { ConversionNote } from "@/components/conversion/ConversionOptions";
import { ConversionPrivacyDisclosure } from "@/components/conversion/ConversionPrivacyDisclosure";
import {
  ConversionError,
  toConversionError,
} from "@/core/conversion/conversion-errors";
import type { ConversionProgress } from "@/core/conversion/conversion-types";
import { formatBytes } from "@/core/engine/processing-limits";
import { comparePdfs, COMPARE_LIMITS, type CompareResult } from "@/core/pdf/compare";

function PdfSlot({
  label,
  file,
  onFiles,
  onClear,
  disabled,
}: {
  label: string;
  file: File | null;
  onFiles: (files: File[]) => void;
  onClear: () => void;
  disabled: boolean;
}) {
  if (!file) {
    return (
      <div>
        <p className="mb-1.5 text-[13px] font-medium text-text">{label}</p>
        <ConversionDropzone
          accept=".pdf,application/pdf"
          onFiles={onFiles}
          disabled={disabled}
          title={`Drop PDF ${label}`}
          hint="PDF only · browser-local"
          icon="FileSearch"
          inputLabel={`Choose PDF ${label}`}
        />
      </div>
    );
  }
  return (
    <div>
      <p className="mb-1.5 text-[13px] font-medium text-text">{label}</p>
      <div className="flex items-center gap-2 rounded-[7px] border border-border bg-surface-2 px-2.5 py-2">
        <Icon name="FileText" className="size-4 shrink-0 text-muted" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-medium text-text">{file.name}</p>
          <p className="text-[11.5px] text-faint">{formatBytes(file.size)}</p>
        </div>
        <button
          type="button"
          onClick={onClear}
          className="text-[11.5px] text-accent hover:underline"
        >
          Clear
        </button>
      </div>
    </div>
  );
}

export function VerifyCompareTool() {
  const [first, setFirst] = useState<File | null>(null);
  const [second, setSecond] = useState<File | null>(null);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<ConversionProgress | null>(null);
  const [error, setError] = useState<ConversionError | null>(null);
  const [fileError, setFileError] = useState<ConversionError | null>(null);
  const [result, setResult] = useState<CompareResult | null>(null);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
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

  const choose = async (file: File, slot: "first" | "second") => {
    setFileError(null);
    setError(null);
    setResult(null);
    clearObjectUrl();
    try {
      if (!/\.pdf$/i.test(file.name)) {
        throw new ConversionError("unsupported-format", "Choose two PDF files.");
      }
      if (file.size > COMPARE_LIMITS.maxBytes) {
        throw new ConversionError("file-too-large", "Each PDF must be at most 50 MB.");
      }
      const head = new Uint8Array(await file.slice(0, 5).arrayBuffer());
      if (String.fromCharCode(...head) !== "%PDF-") {
        throw new ConversionError("invalid-signature", "This file does not have a PDF signature.");
      }
      if (slot === "first") setFirst(file);
      else setSecond(file);
    } catch (cause) {
      setFileError(toConversionError(cause));
    }
  };

  const reset = () => {
    abortRef.current?.abort();
    clearObjectUrl();
    setFirst(null);
    setSecond(null);
    setResult(null);
    setError(null);
    setFileError(null);
    setProgress(null);
    setRunning(false);
  };

  const run = async () => {
    if (!first || !second) {
      setFileError(new ConversionError("no-files", "Choose both PDFs to compare."));
      return;
    }
    setFileError(null);
    setError(null);
    setResult(null);
    clearObjectUrl();
    setRunning(true);
    setProgress({ phase: "preparing", percent: 2, message: "Preparing the comparison." });
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const next = await comparePdfs(first, second, {
        signal: controller.signal,
        onProgress: setProgress,
      });
      const url = URL.createObjectURL(
        new Blob([next.reportBytes as BlobPart], { type: "application/pdf" }),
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
      current ? { ...current, phase: "cancelled", message: "Comparison cancelled." } : null,
    );
  };

  return (
    <ToolShell
      title="Verify & Compare"
      description="Compare two PDFs page by page with a browser-local raster diff. The report highlights changed pixels and reports page-count differences."
      icon="Files"
      mode="browser"
      limits={
        <>
          Two PDFs up to {formatBytes(COMPARE_LIMITS.maxBytes)} each and{" "}
          {COMPARE_LIMITS.maxPages} pages each. Files stay in this browser tab.
        </>
      }
      aside={
        <>
          <Card>
            <h2 className="text-[14px] font-semibold text-text">What is compared</h2>
            <ul className="mt-1.5 space-y-1 text-[12px] leading-relaxed text-muted">
              <li>Rendered page pixels at a bounded resolution.</li>
              <li>Changed-pixel percentage per page.</li>
              <li>Page count and page-size differences.</li>
              <li>A PDF report plus per-page diff PNGs.</li>
            </ul>
          </Card>
          <Card className="border-warning/30 bg-warning-soft/40">
            <h2 className="text-[14px] font-semibold text-text">Visual, not semantic</h2>
            <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
              A visual diff does not tell you whether a change is a correction,
              a formatting shift or hidden metadata. It does not classify text
              edits.
            </p>
          </Card>
        </>
      }
    >
      {result ? (
        <>
          <ConversionDownload
            output={{
              name: result.reportName,
              mimeType: "application/pdf",
              size: result.reportBytes.byteLength,
              objectUrl: objectUrl ?? undefined,
              files: result.diffFiles.map((file) => ({
                name: file.name,
                mimeType: "image/png",
                bytes: file.bytes,
                size: file.bytes.byteLength,
              })),
              archive: {
                name: result.archive.name,
                mimeType: "application/zip",
                bytes: result.archive.bytes,
                size: result.archive.size,
              },
            }}
            onReset={reset}
            title="Comparison report is ready"
          />
          <ConversionSummary summary={result.summary} title="Comparison result" />
          <ConversionWarnings
            warnings={result.warnings.map((message, index) => ({
              code: `compare-warning-${index}`,
              message,
            }))}
          />
          <Card>
            <h2 className="text-[14px] font-semibold text-text">Changed pages</h2>
            <ul className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {result.pages.map((page) => (
                <li
                  key={page.pageNumber}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-[7px] bg-surface-2 px-2.5 py-1.5"
                >
                  <span className="text-[12.5px] text-text">Page {page.pageNumber}</span>
                  <span className="flex items-center gap-1.5">
                    {page.sizeMismatch ? (
                      <Badge tone="warning">size differs</Badge>
                    ) : null}
                    <Badge tone={page.changedPixels > 0 ? "danger" : "success"}>
                      {page.changedPercent.toFixed(2)}% changed
                    </Badge>
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </>
      ) : null}
      {fileError ? <ConversionErrorPanel error={fileError} /> : null}
      {error ? <ConversionErrorPanel error={error} /> : null}
      {running && progress ? (
        <ConversionProgressPanel progress={progress} onCancel={cancel} />
      ) : null}

      <ToolStep
        step={1}
        title="Choose the two PDFs"
        description="A is the earlier version; B is the later version. Both are rendered locally."
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <PdfSlot
            label="A — earlier version"
            file={first}
            onFiles={(files) => {
              if (files[0]) void choose(files[0], "first");
            }}
            onClear={() => {
              setFirst(null);
              setResult(null);
              clearObjectUrl();
            }}
            disabled={running}
          />
          <PdfSlot
            label="B — later version"
            file={second}
            onFiles={(files) => {
              if (files[0]) void choose(files[0], "second");
            }}
            onClear={() => {
              setSecond(null);
              setResult(null);
              clearObjectUrl();
            }}
            disabled={running}
          />
        </div>
        <ConversionNote>
          Encrypted PDFs must be unlocked first. The comparison is raster-based
          and does not inspect hidden metadata or text semantics.
        </ConversionNote>
      </ToolStep>
      <ConversionPrivacyDisclosure mode="browser">
        <p className="mt-1.5 text-[11.5px] text-faint">
          Both PDFs and every rendered diff remain in this tab. No document is
          uploaded and no external service is contacted.
        </p>
      </ConversionPrivacyDisclosure>
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[14px] font-medium text-text">Compare pages</p>
            <p className="mt-0.5 text-[12.5px] text-muted">
              {first?.name ?? "no A"} · {second?.name ?? "no B"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void run()}
            disabled={running || !first || !second}
            className={buttonClasses("primary", "md")}
          >
            <Icon name="Files" className="size-4" />
            Compare PDFs
          </button>
        </div>
      </Card>
    </ToolShell>
  );
}
