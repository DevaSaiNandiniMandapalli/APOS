import { useEffect, useMemo, useRef, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Icon } from "@/components/ui/Icon";
import { buttonClasses } from "@/components/ui/Button";
import { ToolShell, ToolStep } from "@/components/processing/ToolShell";
import { PdfDropzone } from "@/components/files/PdfDropzone";
import { PdfThumbnailGrid } from "@/components/pdf-preview/PdfThumbnailGrid";
import { DownloadPanel } from "@/components/downloads/DownloadPanel";
import { ProcessingProgressPanel } from "@/components/processing/ProcessingProgressPanel";
import { ToolErrorPanel } from "@/components/processing/ToolErrorPanel";
import { ConversionErrorPanel } from "@/components/conversion/ConversionError";
import { ConversionPrivacyDisclosure } from "@/components/conversion/ConversionPrivacyDisclosure";
import { getDocument, type PDFDocumentProxy } from "@/core/pdf/pdfjs";
import { inspectSelectedPdf, type SelectedPdf } from "@/core/pdf/selected-pdf";
import { inspectPdfFormBytes } from "@/core/pdf/forms";
import { PROCESSING_LIMITS, formatBytes } from "@/core/engine/processing-limits";
import type { ProcessingProgress } from "@/core/engine/processing-progress";
import {
  ProcessingError,
  toProcessingError,
} from "@/core/engine/processing-errors";
import { toConversionError } from "@/core/conversion/conversion-errors";
import { validatePdfFile } from "@/core/files/file-validator";
import {
  redactionPagesLabel,
  validateRedactRegions,
  type NormalizedRect,
  type RedactRegion,
} from "@/core/redact/redact-geometry";
import {
  secureRedactPdf,
  type SecureRedactResult,
} from "@/core/redact/secure-redact";
import { RedactPageView } from "./RedactPageView";

type MarkMode = "area" | "text";

function regionCopy(rect: NormalizedRect, pageNumber: number): RedactRegion {
  return {
    id: crypto.randomUUID(),
    pageNumber,
    ...rect,
  };
}

export function RedactPdfTool() {
  const [selected, setSelected] = useState<SelectedPdf | null>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [mode, setMode] = useState<MarkMode>("area");
  const [previewBlackout, setPreviewBlackout] = useState(true);
  const [sanitizeMetadata, setSanitizeMetadata] = useState(true);
  const [regions, setRegions] = useState<RedactRegion[]>([]);
  const [loadingFile, setLoadingFile] = useState(false);
  const [loadingPdf, setLoadingPdf] = useState(false);
  const [fileError, setFileError] = useState<ReturnType<typeof toConversionError> | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState<ProcessingProgress | null>(null);
  const [processError, setProcessError] = useState<ProcessingError | null>(null);
  const [result, setResult] = useState<SecureRedactResult | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const viewerRef = useRef<HTMLDivElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);

  const pageCount = selected?.pageCount ?? 0;
  const pageRegions = useMemo(
    () => regions.filter((region) => region.pageNumber === pageNumber),
    [regions, pageNumber],
  );
  const regionErrors = useMemo(
    () => (selected ? validateRedactRegions(regions, pageCount) : []),
    [selected, regions, pageCount],
  );
  const canApply =
    Boolean(selected) &&
    Boolean(pdf) &&
    regions.length > 0 &&
    regionErrors.length === 0 &&
    !processing &&
    !result;

  useEffect(() => {
    if (!selected) {
      setPdf(null);
      setLoadingPdf(false);
      return;
    }
    let cancelled = false;
    let loadingTask: ReturnType<typeof getDocument> | null = null;
    setLoadingPdf(true);
    setPreviewError(null);
    const load = async () => {
      try {
        const bytes = new Uint8Array(await selected.file.arrayBuffer());
        loadingTask = getDocument({ data: bytes });
        const document = await loadingTask.promise;
        if (cancelled) {
          await loadingTask.destroy();
          return;
        }
        setPdf(document);
        setPageNumber((current) =>
          Math.max(1, Math.min(selected.pageCount, current)),
        );
      } catch (cause) {
        if (cancelled) return;
        const message = cause instanceof Error ? cause.message : String(cause);
        setPreviewError(
          /password|encrypt/i.test(message)
            ? "This PDF is password-protected and cannot be previewed."
            : "The PDF preview could not be rendered.",
        );
        setPdf(null);
      } finally {
        if (!cancelled) setLoadingPdf(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
      void loadingTask?.destroy();
    };
  }, [selected]);

  useEffect(() => {
    if (!confirmOpen) return;
    const timer = window.setTimeout(() => confirmRef.current?.focus(), 30);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setConfirmOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKey);
    };
  }, [confirmOpen]);

  const addFile = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setLoadingFile(true);
    setFileError(null);
    setProcessError(null);
    setResult(null);
    setRegions([]);
    setPageNumber(1);
    setZoom(1);
    try {
      await validatePdfFile(file);
      const selectedPdf = await inspectSelectedPdf(file);
      const input = await validatePdfFile(file);
      const inspection = await inspectPdfFormBytes(input.bytes);
      if (inspection.hasXFA) {
        throw new Error(
          "This PDF uses XFA forms. Secure redaction does not evaluate XFA; use a dedicated XFA editor.",
        );
      }
      setSelected(selectedPdf);
    } catch (cause) {
      setSelected(null);
      setPdf(null);
      setFileError(toConversionError(cause));
    } finally {
      setLoadingFile(false);
    }
  };

  const clearAll = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setSelected(null);
    setPdf(null);
    setRegions([]);
    setPageNumber(1);
    setZoom(1);
    setMode("area");
    setPreviewBlackout(true);
    setSanitizeMetadata(true);
    setFileError(null);
    setPreviewError(null);
    setProcessError(null);
    setProgress(null);
    setResult(null);
    setConfirmOpen(false);
    setConfirmed(false);
    setProcessing(false);
  };

  const addRegion = (rect: NormalizedRect) => {
    if (!selected) return;
    if (regions.length >= PROCESSING_LIMITS.maxRedactRegions) {
      setFileError(
        toConversionError(
          new Error(
            `At most ${PROCESSING_LIMITS.maxRedactRegions} redaction regions are allowed.`,
          ),
        ),
      );
      return;
    }
    setRegions((current) => [...current, regionCopy(rect, pageNumber)]);
    setResult(null);
  };

  const addRegions = (rects: NormalizedRect[]) => {
    if (!selected) return;
    const remaining = PROCESSING_LIMITS.maxRedactRegions - regions.length;
    if (rects.length > remaining) {
      setFileError(
        toConversionError(
          new Error(
            `At most ${PROCESSING_LIMITS.maxRedactRegions} redaction regions are allowed.`,
          ),
        ),
      );
      return;
    }
    setRegions((current) => [
      ...current,
      ...rects.map((rect) => regionCopy(rect, pageNumber)),
    ]);
    setResult(null);
  };

  const removeRegion = (id: string) => {
    setRegions((current) => current.filter((region) => region.id !== id));
    setResult(null);
  };

  const clearPage = () => {
    setRegions((current) =>
      current.filter((region) => region.pageNumber !== pageNumber),
    );
  };

  const fitWidth = async () => {
    if (!pdf) return;
    try {
      const page = await pdf.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 1 });
      const available = (viewerRef.current?.clientWidth ?? 760) - 48;
      const next = Math.max(0.5, Math.min(2.5, available / viewport.width));
      setZoom(Math.round(next * 100) / 100);
      page.cleanup();
    } catch {
      setZoom(1);
    }
  };

  const apply = async () => {
    if (!selected || !canApply) return;
    setConfirmOpen(false);
    setConfirmed(false);
    setProcessing(true);
    setProcessError(null);
    setResult(null);
    const controller = new AbortController();
    abortRef.current = controller;
    setProgress({
      phase: "validating",
      percent: 0,
      current: 0,
      total: pageCount,
      message: "Preparing secure redaction.",
    });
    try {
      const next = await secureRedactPdf(
        selected.file,
        { regions, sanitizeMetadata },
        {
          signal: controller.signal,
          onProgress: setProgress,
        },
      );
      setResult(next);
    } catch (cause) {
      setProcessError(toProcessingError(cause));
    } finally {
      setProcessing(false);
      abortRef.current = null;
    }
  };

  const cancel = () => {
    abortRef.current?.abort();
  };

  return (
    <ToolShell
      title="Redact PDF"
      description="Permanently remove selected text, images and graphics by rebuilding every page as a redacted image. The output contains no original text, forms, annotations, attachments or hidden content."
      icon="Eraser"
      mode="browser"
      limits={
        <>
          Up to {formatBytes(PROCESSING_LIMITS.maxFileBytes)}, {PROCESSING_LIMITS.maxRedactPages} pages
          and {PROCESSING_LIMITS.maxRedactRegions} marked regions. Every page is rasterized at approximately{" "}
          {PROCESSING_LIMITS.redactRenderDpi} DPI, so output text is not selectable and forms/links are removed.
        </>
      }
      aside={
        <>
          <ConversionPrivacyDisclosure mode="browser" />
          <Card>
            <h2 className="text-[13px] font-semibold text-text">What is removed</h2>
            <ul className="mt-1.5 space-y-1 text-[11.5px] leading-relaxed text-muted">
              <li>Original text operators, fonts and hidden/OCR text.</li>
              <li>Original raster images and vector paths.</li>
              <li>AcroForm fields, widget appearances and JavaScript.</li>
              <li>Annotations, comments and appearance streams.</li>
              <li>Embedded files, optional-content groups and attachments.</li>
              <li>Document metadata by default.</li>
              <li>All pages are rebuilt as one image per page.</li>
            </ul>
          </Card>
          <Card className="border-warning/30 bg-warning-soft/40">
            <h2 className="text-[13px] font-semibold text-text">Important trade-off</h2>
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">
              The output is image-only. Text is not selectable or searchable.
              Forms, links, comments and accessibility text are not preserved.
              Unrelated visible content remains, but becomes raster.
            </p>
          </Card>
          <Card>
            <h2 className="text-[13px] font-semibold text-text">Secure by design</h2>
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">
              Black boxes are painted into the rendered page before encoding.
              No original PDF objects are copied into the output. The source PDF
              is never overwritten.
            </p>
          </Card>
        </>
      }
    >
      {result ? (
        <div className="space-y-3">
          <Card className="border-success/30 bg-success-soft/40">
            <div className="flex items-start gap-2.5">
              <Icon name="ShieldCheck" className="mt-0.5 size-4 shrink-0 text-success" />
              <div>
                <p className="text-[13px] font-medium text-text">Redacted PDF is ready</p>
                <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">
                  {result.summary.regionCount} region
                  {result.summary.regionCount === 1 ? "" : "s"} on{" "}
                  {redactionPagesLabel(regions)}. {result.summary.pageCount} page
                  {result.summary.pageCount === 1 ? "" : "s"} rebuilt as images.{" "}
                  {result.summary.sanitizedMetadata
                    ? "Metadata was removed."
                    : "Basic metadata was copied from the source."}{" "}
                  The output was reopened and checked for text, forms, annotations and metadata.
                </p>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-[7px] bg-surface/70 px-2.5 py-2">
                <p className="text-[10.5px] text-faint">Pages</p>
                <p className="text-[12.5px] font-semibold text-text">{result.summary.pageCount}</p>
              </div>
              <div className="rounded-[7px] bg-surface/70 px-2.5 py-2">
                <p className="text-[10.5px] text-faint">Regions</p>
                <p className="text-[12.5px] font-semibold text-text">{result.summary.regionCount}</p>
              </div>
              <div className="rounded-[7px] bg-surface/70 px-2.5 py-2">
                <p className="text-[10.5px] text-faint">Output</p>
                <p className="text-[12.5px] font-semibold text-text">
                  {formatBytes(result.summary.outputBytes)}
                </p>
              </div>
              <div className="rounded-[7px] bg-surface/70 px-2.5 py-2">
                <p className="text-[10.5px] text-faint">Duration</p>
                <p className="text-[12.5px] font-semibold text-text">{result.summary.durationMs} ms</p>
              </div>
            </div>
          </Card>
          <DownloadPanel
            files={result.files}
            onReset={clearAll}
            title="Redacted PDF is ready"
          />
        </div>
      ) : null}

      {fileError ? <ConversionErrorPanel error={fileError} /> : null}
      {previewError ? (
        <Card className="border-warning/30 bg-warning-soft/40">
          <p className="text-[12px] font-medium text-text">Preview unavailable</p>
          <p className="mt-1 text-[11.5px] text-muted">{previewError}</p>
        </Card>
      ) : null}
      {processError ? <ToolErrorPanel error={processError} /> : null}
      {processing && progress ? (
        <ProcessingProgressPanel progress={progress} onCancel={cancel} />
      ) : null}

      {!selected ? (
        <ToolStep
          step={1}
          title="Choose a PDF to redact"
          description="The file is read locally and is never uploaded. Encrypted PDFs and XFA forms must be handled separately."
        >
          <PdfDropzone
            onFiles={(files) => void addFile(files)}
            disabled={loadingFile || processing}
            title="Drop a PDF to redact securely"
            hint="Choose a PDF from your device"
          />
          {loadingFile ? <p className="mt-2 text-[11.5px] text-muted">Reading PDF and checking for XFA.</p> : null}
          <p className="mt-2 text-[11px] leading-relaxed text-faint">
            Secure redaction rebuilds every page as an image. Text, forms, annotations,
            attachments and hidden content are not carried into the output.
          </p>
        </ToolStep>
      ) : result ? null : (
        <>
          <Card>
            <div className="flex flex-wrap items-start gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-[8px] border border-border bg-surface-2 text-muted">
                <Icon name="FileText" className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-medium text-text">{selected.name}</p>
                <p className="mt-0.5 text-[11.5px] text-muted">
                  {formatBytes(selected.size)} · {selected.pageCount} page
                  {selected.pageCount === 1 ? "" : "s"} · PDF {selected.pdfVersion}
                </p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  <Badge tone="success">Browser-local</Badge>
                  <Badge tone="accent">Raster redaction</Badge>
                </div>
              </div>
              <button
                type="button"
                onClick={clearAll}
                disabled={processing}
                className={buttonClasses("ghost", "sm", "h-8 px-2 text-[11.5px]")}
              >
                Replace file
              </button>
            </div>
          </Card>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
            <Card className="min-w-0">
              <h2 className="text-[13px] font-semibold text-text">Pages</h2>
              <p className="mt-0.5 text-[11px] text-muted">
                Thumbnails navigate pages. Redaction applies to every page.
              </p>
              <div className="mt-3 max-h-[560px] overflow-y-auto pr-1">
                <PdfThumbnailGrid
                  file={selected.file}
                  maxPages={40}
                  compact
                  selected={new Set([pageNumber])}
                  onToggle={(page) => setPageNumber(page)}
                  label="Page thumbnails"
                />
              </div>
            </Card>

            <div className="min-w-0 space-y-3" ref={viewerRef}>
              <Card>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setMode("area")}
                      aria-pressed={mode === "area"}
                      className={buttonClasses(mode === "area" ? "primary" : "secondary", "sm")}
                    >
                      <Icon name="SquareDashed" className="size-3.5" />
                      Mark area
                    </button>
                    <button
                      type="button"
                      onClick={() => setMode("text")}
                      aria-pressed={mode === "text"}
                      className={buttonClasses(mode === "text" ? "primary" : "secondary", "sm")}
                    >
                      <Icon name="ScanText" className="size-3.5" />
                      Select text
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setZoom((value) => Math.max(0.5, Math.round((value - 0.25) * 100) / 100))}
                      className={buttonClasses("secondary", "sm", "h-8 px-2")}
                      aria-label="Zoom out"
                    >
                      −
                    </button>
                    <span className="min-w-12 text-center text-[11.5px] tabular-nums text-muted">
                      {Math.round(zoom * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() => setZoom((value) => Math.min(2.5, Math.round((value + 0.25) * 100) / 100))}
                      className={buttonClasses("secondary", "sm", "h-8 px-2")}
                      aria-label="Zoom in"
                    >
                      +
                    </button>
                    <button
                      type="button"
                      onClick={() => void fitWidth()}
                      className={buttonClasses("ghost", "sm", "h-8 px-2 text-[11px]")}
                    >
                      Fit
                    </button>
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPageNumber((value) => Math.max(1, value - 1))}
                      disabled={pageNumber <= 1}
                      className={buttonClasses("secondary", "sm", "h-8 px-2")}
                      aria-label="Previous page"
                    >
                      <Icon name="ChevronLeft" className="size-3.5" />
                    </button>
                    <label className="flex items-center gap-1.5 text-[11.5px] text-muted">
                      Page
                      <input
                        type="number"
                        min={1}
                        max={selected.pageCount}
                        value={pageNumber}
                        onChange={(event) => {
                          const next = Number(event.target.value);
                          if (Number.isInteger(next) && next >= 1 && next <= selected.pageCount) {
                            setPageNumber(next);
                          }
                        }}
                        className="h-8 w-16 rounded-[6px] border border-border bg-surface px-2 text-center text-[11.5px] text-text outline-none focus:border-accent/50"
                        aria-label="Current page"
                      />
                      of {selected.pageCount}
                    </label>
                    <button
                      type="button"
                      onClick={() => setPageNumber((value) => Math.min(selected.pageCount, value + 1))}
                      disabled={pageNumber >= selected.pageCount}
                      className={buttonClasses("secondary", "sm", "h-8 px-2")}
                      aria-label="Next page"
                    >
                      <Icon name="ChevronRight" className="size-3.5" />
                    </button>
                  </div>
                  <label className="flex items-center gap-2 text-[11.5px] text-muted">
                    <input
                      type="checkbox"
                      checked={previewBlackout}
                      onChange={(event) => setPreviewBlackout(event.target.checked)}
                      className="size-4 accent-[var(--color-accent)]"
                    />
                    Preview blackout
                  </label>
                </div>
              </Card>

              {loadingPdf ? (
                <Card>
                  <p className="flex items-center gap-2 text-[12px] text-muted">
                    <Icon name="LoaderCircle" className="size-4 animate-spin" />
                    Loading the page renderer.
                  </p>
                </Card>
              ) : (
                <Card>
                  <RedactPageView
                    pdf={pdf}
                    pageNumber={pageNumber}
                    zoom={zoom}
                    regions={pageRegions}
                    mode={mode}
                    previewBlackout={previewBlackout}
                    onAddRegion={addRegion}
                    onAddRegions={addRegions}
                    disabled={processing || Boolean(result)}
                  />
                </Card>
              )}

              <Card>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[13px] font-semibold text-text">Pending redactions</h2>
                    <p className="mt-0.5 text-[11.5px] text-muted">
                      {regions.length === 0
                        ? "No regions marked yet."
                        : `${regions.length} region${regions.length === 1 ? "" : "s"} on ${redactionPagesLabel(regions)}.`}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={clearPage}
                      disabled={pageRegions.length === 0 || processing || Boolean(result)}
                      className={buttonClasses("ghost", "sm", "h-7 px-2 text-[11px]")}
                    >
                      Clear page
                    </button>
                    <button
                      type="button"
                      onClick={() => setRegions([])}
                      disabled={regions.length === 0 || processing || Boolean(result)}
                      className={buttonClasses("ghost", "sm", "h-7 px-2 text-[11px]")}
                    >
                      Clear all
                    </button>
                  </div>
                </div>
                {regions.length > 0 ? (
                  <ul className="mt-3 divide-y divide-border rounded-[8px] border border-border">
                    {regions.map((region, index) => (
                      <li key={region.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
                        <span className="text-[11px] tabular-nums text-faint">#{index + 1}</span>
                        <span className="min-w-0 flex-1 text-[11.5px] text-text">
                          Page {region.pageNumber} · {Math.round(region.x * 100)}% /{" "}
                          {Math.round(region.y * 100)}% ·{" "}
                          {Math.round(region.width * 100)}% × {Math.round(region.height * 100)}%
                        </span>
                        <button
                          type="button"
                          onClick={() => removeRegion(region.id)}
                          disabled={processing || Boolean(result)}
                          className={buttonClasses("ghost", "sm", "h-7 px-2 text-[11px]")}
                          aria-label={`Remove redaction region ${index + 1}`}
                        >
                          Remove
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {regionErrors.length > 0 && regions.length > 0 ? (
                  <p className="mt-2 text-[11px] text-warning">{regionErrors[0]}</p>
                ) : null}
              </Card>

              <Card>
                <label className="flex items-start gap-2.5 text-[11.5px] leading-relaxed text-muted">
                  <input
                    type="checkbox"
                    checked={sanitizeMetadata}
                    disabled={processing || Boolean(result)}
                    onChange={(event) => setSanitizeMetadata(event.target.checked)}
                    className="mt-0.5 size-4 accent-[var(--color-accent)]"
                  />
                  <span>
                    <span className="font-medium text-text">Remove document metadata (recommended).</span>{" "}
                    Title, author, subject, keywords, creator, producer and XMP metadata are
                    omitted. Annotations, forms, attachments, hidden text and optional content
                    are always removed by raster redaction. If unchecked, only basic Info fields
                    are copied from the source.
                  </span>
                </label>
              </Card>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmed(false);
                    setConfirmOpen(true);
                  }}
                  disabled={!canApply}
                  className={buttonClasses("danger", "md")}
                >
                  <Icon name="Eraser" className="size-4" />
                  Apply permanent redaction
                </button>
                <span className="text-[11px] text-faint">
                  {regions.length === 0
                    ? "Mark at least one region first."
                    : "A confirmation is required before permanent removal."}
                </span>
              </div>
            </div>
          </div>
        </>
      )}

      {confirmOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center px-3 py-8"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setConfirmOpen(false);
          }}
        >
          <div className="absolute inset-0 bg-black/45 backdrop-blur-[2px]" />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="redact-confirm-title"
            className="relative w-full max-w-lg rounded-[14px] border border-border bg-surface p-4 shadow-[var(--shadow-md)] sm:p-5"
          >
            <div className="flex items-start gap-2.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-[8px] bg-danger-soft text-danger">
                <Icon name="AlertTriangle" className="size-4" />
              </span>
              <div>
                <h2 id="redact-confirm-title" className="text-[16px] font-semibold text-text">
                  Permanently redact this PDF?
                </h2>
                <p className="mt-1 text-[12px] leading-relaxed text-muted">
                  This cannot be undone. {regions.length} marked region
                  {regions.length === 1 ? "" : "s"} on {redactionPagesLabel(regions)} will
                  be blacked out. All {pageCount} page{pageCount === 1 ? "" : "s"} will be
                  rebuilt as images. Original text, images, vectors, forms, annotations,
                  attachments and hidden content will not be carried into the output.
                </p>
              </div>
            </div>
            <label className="mt-4 flex cursor-pointer items-start gap-2 rounded-[8px] border border-danger/25 bg-danger-soft/30 px-3 py-2.5 text-[11.5px] leading-relaxed text-muted">
              <input
                ref={confirmRef}
                type="checkbox"
                checked={confirmed}
                onChange={(event) => setConfirmed(event.target.checked)}
                className="mt-0.5 size-4 accent-[var(--color-danger)]"
              />
              I understand this permanently removes the selected content and
              that the output will be image-only.
            </label>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className={buttonClasses("secondary", "sm")}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void apply()}
                disabled={!confirmed}
                className={buttonClasses("danger", "sm")}
              >
                <Icon name="Eraser" className="size-3.5" />
                Apply permanent redaction
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </ToolShell>
  );
}
