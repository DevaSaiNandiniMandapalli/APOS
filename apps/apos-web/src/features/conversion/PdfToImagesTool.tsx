import { useEffect, useRef, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { buttonClasses } from "@/components/ui/Button";
import { ToolShell, ToolStep } from "@/components/processing/ToolShell";
import { PdfDropzone } from "@/components/files/PdfDropzone";
import { PdfThumbnailGrid } from "@/components/pdf-preview/PdfThumbnailGrid";
import { ConversionDownload } from "@/components/conversion/ConversionDownload";
import { ConversionErrorPanel } from "@/components/conversion/ConversionError";
import { ConversionNote, OptionField, SegmentedOptions } from "@/components/conversion/ConversionOptions";
import { ConversionProgressPanel } from "@/components/conversion/ConversionProgress";
import { ConversionSummary } from "@/components/conversion/ConversionSummary";
import { ConversionWarnings } from "@/components/conversion/ConversionWarnings";
import { ConversionError, toConversionError } from "@/core/conversion/conversion-errors";
import { CONVERSION_LIMITS } from "@/core/conversion/conversion-limits";
import {
  renderPdfToImages,
  type PdfImageFormat,
  type PdfToImagesResult,
} from "@/core/conversion/pdf-to-images";
import {
  extractPdfImages,
  type ExtractImagesResult,
} from "@/core/conversion/extract-pdf-images";
import type { ConversionProgress, ConversionOutput } from "@/core/conversion/conversion-types";
import { formatBytes } from "@/core/engine/processing-limits";
import { parseRangeList } from "@/core/pdf/page-ranges";
import { inspectSelectedPdf, type SelectedPdf } from "@/core/pdf/selected-pdf";

type Dpi = 96 | 150 | 300;
type ExtractMode = "pages" | "embedded";

export function PdfToImagesTool() {
  const [selected, setSelected] = useState<SelectedPdf | null>(null);
  const [mode, setMode] = useState<ExtractMode>("pages");
  const [pages, setPages] = useState<Set<number>>(new Set());
  const [range, setRange] = useState("1");
  const [format, setFormat] = useState<PdfImageFormat>("png");
  const [dpi, setDpi] = useState<Dpi>(150);
  const [quality, setQuality] = useState(90);
  const [loadingFile, setLoadingFile] = useState(false);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<ConversionProgress | null>(null);
  const [error, setError] = useState<ConversionError | null>(null);
  const [selectionError, setSelectionError] = useState<ConversionError | null>(
    null,
  );
  const [result, setResult] = useState<PdfToImagesResult | ExtractImagesResult | null>(null);
  const [previews, setPreviews] = useState<
    Array<{ name: string; url: string; pageNumber: number }>
  >([]);
  const abortRef = useRef<AbortController | null>(null);
  const previewUrlsRef = useRef<string[]>([]);

  const clearPreviewUrls = () => {
    for (const url of previewUrlsRef.current) URL.revokeObjectURL(url);
    previewUrlsRef.current = [];
    setPreviews([]);
  };

  useEffect(
    () => () => {
      abortRef.current?.abort();
      for (const url of previewUrlsRef.current) URL.revokeObjectURL(url);
    },
    [],
  );

  const resetResult = () => {
    abortRef.current?.abort();
    setRunning(false);
    setProgress(null);
    setError(null);
    setResult(null);
    clearPreviewUrls();
  };

  const selectFile = async (incoming: File[]) => {
    const file = incoming[0];
    if (!file) return;
    resetResult();
    setSelected(null);
    setPages(new Set());
    setSelectionError(null);
    setLoadingFile(true);
    try {
      const inspected = await inspectSelectedPdf(file);
      setSelected(inspected);
      const initial = Array.from(
        { length: Math.min(inspected.pageCount, CONVERSION_LIMITS.pdfToImagesMaxPages) },
        (_, index) => index + 1,
      );
      setPages(new Set(initial));
      setRange(
        initial.length <= 1 ? "1" : `1-${initial[initial.length - 1]}`,
      );
      if (inspected.pageCount > CONVERSION_LIMITS.pdfToImagesMaxPages) {
        setSelectionError(
          new ConversionError(
            "page-limit",
            `This PDF has ${inspected.pageCount} pages. The first ${CONVERSION_LIMITS.pdfToImagesMaxPages} are selected; choose a smaller range if needed.`,
          ),
        );
      }
    } catch (cause) {
      setSelectionError(toConversionError(cause));
    } finally {
      setLoadingFile(false);
    }
  };

  const applyRange = () => {
    if (!selected) return;
    try {
      const parsed = parseRangeList(range, selected.pageCount).flat();
      const unique = [...new Set(parsed)];
      if (unique.length === 0) {
        throw new ConversionError("no-pages", "Select at least one page.");
      }
      if (unique.length > CONVERSION_LIMITS.pdfToImagesMaxPages) {
        throw new ConversionError(
          "page-limit",
          `Select at most ${CONVERSION_LIMITS.pdfToImagesMaxPages} pages per export.`,
        );
      }
      setPages(new Set(unique));
      setSelectionError(null);
    } catch (cause) {
      setSelectionError(toConversionError(cause));
    }
  };

  const togglePage = (page: number) => {
    setSelectionError(null);
    setPages((current) => {
      const next = new Set(current);
      if (next.has(page)) next.delete(page);
      else if (next.size >= CONVERSION_LIMITS.pdfToImagesMaxPages) {
        setSelectionError(
          new ConversionError(
            "page-limit",
            `Select at most ${CONVERSION_LIMITS.pdfToImagesMaxPages} pages per export.`,
          ),
        );
        return current;
      } else next.add(page);
      return next;
    });
  };

  const handleExport = async () => {
    if (!selected) return;
    if (mode === "pages" && pages.size === 0) {
      setSelectionError(
        new ConversionError("no-pages", "Select at least one page to export."),
      );
      return;
    }
    resetResult();
    setRunning(true);
    setProgress({
      phase: "preparing",
      percent: 2,
      message: "Preparing the image export…",
    });
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const orderedPages = [...pages].sort((a, b) => a - b);
      const next: PdfToImagesResult | ExtractImagesResult =
        mode === "embedded"
          ? await extractPdfImages(
              selected.file,
              { baseName: selected.name },
              { signal: controller.signal, onProgress: setProgress },
            )
          : await renderPdfToImages(
              selected.file,
              {
                pages: orderedPages,
                format,
                dpi,
                quality: quality / 100,
                baseName: selected.name,
              },
              { signal: controller.signal, onProgress: setProgress },
            );
      const urls: string[] = [];
      const nextPreviews = next.files.slice(0, 12).map((file, fileIndex) => {
        const url = URL.createObjectURL(
          new Blob([file.bytes as BlobPart], { type: file.mimeType }),
        );
        urls.push(url);
        return {
          name: file.name,
          url,
          pageNumber: "pageNumber" in file ? file.pageNumber : fileIndex + 1,
        };
      });
      previewUrlsRef.current = urls;
      setPreviews(nextPreviews);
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
      current
        ? { ...current, phase: "cancelled", message: "Image export cancelled." }
        : null,
    );
  };

  const handleReset = () => {
    resetResult();
    setSelected(null);
    setPages(new Set());
    setSelectionError(null);
  };

  const output: ConversionOutput | null = result
    ? {
        name: result.archive.name,
        mimeType: "application/zip",
        size: result.archive.size,
        archive: result.archive,
        files: result.files.map((file) => ({
          name: file.name,
          mimeType: file.mimeType,
          bytes: file.bytes,
          size: file.size,
        })),
        previews,
      }
    : null;

  return (
    <ToolShell
      title="PDF to Images"
      description="Extract only the embedded pictures from a PDF, or render selected pages to PNG/JPEG. Download individually or as a ZIP."
      icon="Image"
      mode="browser"
      limits={
        <>
          Up to {CONVERSION_LIMITS.pdfToImagesMaxPages} pages and{" "}
          {CONVERSION_LIMITS.pdfToImagesMaxDimension} px per side. Rendering is
          capped to keep browser memory bounded.
        </>
      }
      aside={
        <Card>
          <h2 className="text-[14px] font-semibold text-text">Rules</h2>
          <ul className="mt-2 space-y-1.5 text-[12.5px] leading-relaxed text-muted">
            <li>Embedded mode extracts only the images stored in the PDF.</li>
            <li>JPEG images keep their original bytes; lossless images become PNG.</li>
            <li>Transparency masks are baked into PNG alpha when decodable.</li>
            <li>Unsupported encodings (JPEG 2000, CCITT fax) are skipped and reported.</li>
            <li>Page mode renders with PDF.js in a Web Worker; the file never uploads.</li>
            <li>Password-protected PDFs are rejected clearly.</li>
          </ul>
        </Card>
      }
    >
      {output ? (
        <>
          <ConversionDownload
            output={output}
            onReset={handleReset}
            title={
              mode === "embedded"
                ? `${result?.files.length ?? 0} embedded images are ready`
                : `${result?.files.length ?? 0} page images are ready`
            }
          />
          <ConversionSummary
            summary={
              mode === "embedded" && result && "summary" in result
                ? {
                    imagesFound: result.summary.imagesFound,
                    imagesExtracted: result.summary.imagesExtracted,
                    duplicatesRemoved: result.summary.duplicatesRemoved,
                    unsupportedSkipped: result.summary.unsupportedSkipped,
                    archive: result.archive.name,
                  }
                : {
                    pagesExported: result?.files.length ?? 0,
                    format: format.toUpperCase(),
                    dpi,
                    jpegQuality: format === "jpeg" ? `${quality}%` : "N/A",
                    archive: result?.archive.name,
                  }
            }
          />
          <ConversionWarnings
            warnings={(result?.warnings ?? []).map((message, index) => ({
              code: `render-warning-${index}`,
              message,
            }))}
          />
        </>
      ) : (
        <>
          {selectionError ? <ConversionErrorPanel error={selectionError} /> : null}
          {error ? <ConversionErrorPanel error={error} /> : null}
          {running && progress ? (
            <ConversionProgressPanel progress={progress} onCancel={cancel} />
          ) : null}

          <ToolStep
            step={1}
            title="Choose a PDF"
            description="Page structure is read locally before export."
          >
            {!selected ? (
              <PdfDropzone
                onFiles={(files) => void selectFile(files)}
                disabled={loadingFile || running}
                title="Drop a PDF to render"
                hint="Choose a PDF from your device"
              />
            ) : (
              <div className="flex flex-wrap items-center gap-3 rounded-[9px] border border-border bg-surface-2 px-3 py-2.5">
                <Icon name="FileText" className="size-4 text-muted" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-medium text-text">
                    {selected.name}
                  </p>
                  <p className="text-[12px] text-faint">
                    {selected.pageCount} pages · {formatBytes(selected.size)} ·{" "}
                    {selected.dimensions.join(", ")}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleReset}
                  disabled={running}
                  className={buttonClasses("ghost", "sm")}
                >
                  Replace
                </button>
              </div>
            )}
            {loadingFile ? (
              <p className="mt-2 text-[12.5px] text-muted">Reading PDF…</p>
            ) : null}
          </ToolStep>

          {selected ? (
            <>
              <ToolStep
                step={2}
                title={mode === "embedded" ? "Choose what to extract" : "Choose pages"}
                description={
                  mode === "embedded"
                    ? "Only the pictures stored inside the PDF are extracted. JPEGs keep their original bytes; lossless images become PNG."
                    : "Click thumbnails or enter a range. Output order always follows page order."
                }
              >
                <OptionField label="Extraction mode">
                  <SegmentedOptions
                    label="Extraction mode"
                    value={mode}
                    onChange={(value) => {
                      resetResult();
                      setMode(value as ExtractMode);
                    }}
                    options={[
                      {
                        value: "pages",
                        label: "Whole pages",
                        hint: "Render each selected page as an image",
                      },
                      {
                        value: "embedded",
                        label: "Embedded images only",
                        hint: "Beta · Pulls out the pictures stored in the PDF",
                      },
                    ]}
                  />
                </OptionField>

                {mode === "embedded" ? (
                  <div className="mt-3">
                    <ConversionNote>
                      Embedded extraction reads the image objects inside the PDF
                      — logos, photos and graphics — and ignores page text and
                      layout. Images are extracted in document order; identical
                      copies are removed.
                    </ConversionNote>
                  </div>
                ) : (
                <>
                <div className="flex flex-wrap items-end gap-2">
                  <label className="min-w-0 flex-1">
                    <span className="text-[12.5px] font-medium text-text">
                      Page range
                    </span>
                    <input
                      value={range}
                      onChange={(event) => setRange(event.target.value)}
                      placeholder="1-5, 8"
                      className="mt-1 h-9 w-full rounded-[7px] border border-border bg-surface px-2.5 font-mono text-[13px] text-text outline-none focus:border-accent/50"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={applyRange}
                    className={buttonClasses("secondary", "sm")}
                  >
                    <Icon name="ListChecks" className="size-3.5" />
                    Apply range
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (selected.pageCount > CONVERSION_LIMITS.pdfToImagesMaxPages) {
                        setSelectionError(
                          new ConversionError(
                            "page-limit",
                            `Select at most ${CONVERSION_LIMITS.pdfToImagesMaxPages} pages per export.`,
                          ),
                        );
                        return;
                      }
                      setPages(
                        new Set(
                          Array.from(
                            { length: selected.pageCount },
                            (_, index) => index + 1,
                          ),
                        ),
                      );
                      setSelectionError(null);
                    }}
                    className={buttonClasses("ghost", "sm")}
                  >
                    Select all
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPages(new Set());
                      setSelectionError(null);
                    }}
                    className={buttonClasses("ghost", "sm")}
                  >
                    Deselect all
                  </button>
                </div>
                <p className="mt-2 text-[12.5px] text-muted">
                  {pages.size} of {selected.pageCount} pages selected.
                </p>

                {selected.pageCount <= 80 ? (
                  <div className="mt-4">
                    <PdfThumbnailGrid
                      file={selected.file}
                      selected={pages}
                      onToggle={togglePage}
                      label="Click pages to include or exclude them"
                    />
                  </div>
                ) : (
                  <div className="mt-3">
                    <ConversionNote>
                      Visual thumbnails are hidden above 80 pages. Use the page
                      range field; export still renders the selected pages.
                    </ConversionNote>
                  </div>
                )}
                </>
                )}
              </ToolStep>

              {mode === "pages" ? (
              <Card>
                <OptionField label="Image format">
                  <SegmentedOptions
                    label="Image format"
                    value={format}
                    onChange={setFormat}
                    options={[
                      { value: "png", label: "PNG", hint: "Lossless" },
                      { value: "jpeg", label: "JPEG", hint: "Smaller files" },
                    ]}
                  />
                </OptionField>
                <div className="mt-3">
                  <OptionField label="Resolution">
                    <SegmentedOptions
                      label="Resolution"
                      value={String(dpi)}
                      onChange={(value) => setDpi(Number(value) as Dpi)}
                      options={[
                        { value: "96", label: "96 DPI", hint: "Screen" },
                        { value: "150", label: "150 DPI", hint: "Standard" },
                        { value: "300", label: "300 DPI", hint: "Print" },
                      ]}
                    />
                  </OptionField>
                </div>
                {format === "jpeg" ? (
                  <div className="mt-3">
                    <OptionField
                      label={`JPEG quality: ${quality}%`}
                      hint="Higher quality creates larger images."
                    >
                      <input
                        type="range"
                        min={50}
                        max={100}
                        step={5}
                        value={quality}
                        onChange={(event) => setQuality(Number(event.target.value))}
                        className="w-full accent-[var(--color-accent)]"
                        aria-label="JPEG quality"
                      />
                    </OptionField>
                  </div>
                ) : null}
                <div className="mt-3">
                  <ConversionNote>
                    {format === "png"
                      ? "PNG preserves sharp text and transparency-free page backgrounds."
                      : "JPEG produces smaller archives for image-heavy pages; the quality slider controls compression."}
                  </ConversionNote>
                </div>
              </Card>
              ) : null}

              <Card>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[14px] font-medium text-text">
                      {mode === "embedded" ? "Extract embedded images" : "Render selected pages"}
                    </p>
                    <p className="mt-0.5 text-[12.5px] text-muted">
                      Individual image downloads and a ZIP are produced.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleExport()}
                    disabled={
                      running ||
                      loadingFile ||
                      (mode === "pages" && pages.size === 0)
                    }
                    className={buttonClasses("primary", "md")}
                  >
                    <Icon name="Image" className="size-4" />
                    {mode === "embedded"
                      ? "Extract images"
                      : `Export ${pages.size || ""} image${pages.size === 1 ? "" : "s"}`}
                  </button>
                </div>
              </Card>
            </>
          ) : null}
        </>
      )}
    </ToolShell>
  );
}
