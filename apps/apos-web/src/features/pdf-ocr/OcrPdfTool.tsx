import { useEffect, useRef, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { Badge } from "@/components/ui/Badge";
import { buttonClasses } from "@/components/ui/Button";
import { ToolShell, ToolStep } from "@/components/processing/ToolShell";
import { ConversionDropzone } from "@/components/conversion/ConversionDropzone";
import { ConversionDownload } from "@/components/conversion/ConversionDownload";
import { ConversionErrorPanel } from "@/components/conversion/ConversionError";
import { ConversionPrivacyDisclosure } from "@/components/conversion/ConversionPrivacyDisclosure";
import { ConversionProgressPanel } from "@/components/conversion/ConversionProgress";
import { ConversionSummary } from "@/components/conversion/ConversionSummary";
import { ConversionWarnings } from "@/components/conversion/ConversionWarnings";
import { ConversionNote, OptionField, SegmentedOptions } from "@/components/conversion/ConversionOptions";
import { PdfPageSelection } from "@/components/pdf-editor/PdfPageSelection";
import { PageNavigation, PdfEditorToolbar, ZoomControls } from "@/components/pdf-editor/PdfEditorChrome";
import { PdfDocumentViewer } from "@/components/pdf-editor/PdfDocumentViewer";
import { ConversionError, toConversionError } from "@/core/conversion/conversion-errors";
import { validateImageFile } from "@/core/conversion/images-to-pdf";
import { CONVERSION_LIMITS } from "@/core/conversion/conversion-limits";
import { PROCESSING_LIMITS, formatBytes } from "@/core/engine/processing-limits";
import { inspectSelectedPdf, type SelectedPdf } from "@/core/pdf/selected-pdf";
import { runOcr, type OcrResult } from "@/core/ocr/ocr-engine";
import { OCR_LANGUAGES } from "@/core/ocr/language-registry";
import type { ConversionProgress } from "@/core/conversion/conversion-types";

type OcrInput =
  | { kind: "pdf"; file: File; selected: SelectedPdf; previewUrl: null }
  | {
      kind: "image";
      file: File;
      selected: null;
      previewUrl: string;
      width: number;
      height: number;
    };

export function OcrPdfTool() {
  const [input, setInput] = useState<OcrInput | null>(null);
  const [pages, setPages] = useState<Set<number>>(new Set());
  const [pageNumber, setPageNumber] = useState(1);
  const [pageCount, setPageCount] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [fitWidth, setFitWidth] = useState(true);
  const [dpi, setDpi] = useState<150 | 200 | 300>(200);
  const [language, setLanguage] = useState("eng");
  const [loadingFile, setLoadingFile] = useState(false);
  const [fileError, setFileError] = useState<ConversionError | null>(null);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<ConversionProgress | null>(null);
  const [error, setError] = useState<ConversionError | null>(null);
  const [result, setResult] = useState<OcrResult | null>(null);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const imageUrlRef = useRef<string | null>(null);
  const resultUrlRef = useRef<string | null>(null);

  useEffect(
    () => () => {
      abortRef.current?.abort();
      if (imageUrlRef.current) URL.revokeObjectURL(imageUrlRef.current);
      if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
    },
    [],
  );

  const clearResultUrl = () => {
    if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
    resultUrlRef.current = null;
    setResultUrl(null);
  };

  const addFile = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setFileError(null);
    setError(null);
    setResult(null);
    clearResultUrl();
    abortRef.current?.abort();
    if (imageUrlRef.current) URL.revokeObjectURL(imageUrlRef.current);
    imageUrlRef.current = null;
    setLoadingFile(true);
    setInput(null);
    try {
      const isPdf = /\.pdf$/i.test(file.name) || file.type === "application/pdf";
      if (isPdf) {
        const inspected = await inspectSelectedPdf(file);
        const initial = Math.min(
          inspected.pageCount,
          CONVERSION_LIMITS.ocrMaxPages,
        );
        setInput({ kind: "pdf", file, selected: inspected, previewUrl: null });
        setPageCount(inspected.pageCount);
        setPageNumber(1);
        setPages(
          new Set(Array.from({ length: initial }, (_, index) => index + 1)),
        );
        if (inspected.pageCount > CONVERSION_LIMITS.ocrMaxPages) {
          setFileError(
            new ConversionError(
              "page-limit",
              `This PDF has ${inspected.pageCount} pages. Browser OCR supports ${CONVERSION_LIMITS.ocrMaxPages} per run; the first ${CONVERSION_LIMITS.ocrMaxPages} are selected.`,
            ),
          );
        }
      } else if (/\.(png|jpe?g)$/i.test(file.name) || /^image\/(png|jpeg)$/.test(file.type)) {
        const validation = await validateImageFile(file);
        if (validation.format === "webp") {
          throw new ConversionError(
            "unsupported-image",
            "OCR image input supports PNG and JPEG only.",
          );
        }
        const url = URL.createObjectURL(file);
        imageUrlRef.current = url;
        setInput({
          kind: "image",
          file,
          selected: null,
          previewUrl: url,
          width: validation.width,
          height: validation.height,
        });
        setPageCount(1);
        setPageNumber(1);
        setPages(new Set([1]));
      } else {
        throw new ConversionError(
          "unsupported-format",
          "Choose a PDF, PNG or JPEG file for OCR.",
        );
      }
    } catch (cause) {
      setInput(null);
      setFileError(toConversionError(cause));
    } finally {
      setLoadingFile(false);
    }
  };

  const clearAll = () => {
    abortRef.current?.abort();
    if (imageUrlRef.current) URL.revokeObjectURL(imageUrlRef.current);
    imageUrlRef.current = null;
    clearResultUrl();
    setInput(null);
    setPages(new Set());
    setPageCount(0);
    setPageNumber(1);
    setProgress(null);
    setResult(null);
    setError(null);
    setFileError(null);
    setRunning(false);
  };

  const run = async () => {
    if (!input) return;
    if (pages.size === 0) {
      setFileError(new ConversionError("no-pages", "Select at least one page for OCR."));
      return;
    }
    if (pages.size > CONVERSION_LIMITS.ocrMaxPages) {
      setFileError(
        new ConversionError(
          "page-limit",
          `Browser OCR supports at most ${CONVERSION_LIMITS.ocrMaxPages} pages per run.`,
        ),
      );
      return;
    }
    setError(null);
    setResult(null);
    clearResultUrl();
    setRunning(true);
    setProgress({
      phase: "preparing",
      percent: 1,
      message: "Preparing local OCR…",
    });
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const next = await runOcr(
        input.file,
        input.kind,
        {
          pages: [...pages].sort((a, b) => a - b).map((page) => page - 1),
          dpi,
          language,
          baseName: input.file.name.replace(/\.[^.]+$/, "") || "document",
        },
        { signal: controller.signal, onProgress: setProgress },
      );
      const url = URL.createObjectURL(
        new Blob([next.pdfBytes as BlobPart], { type: "application/pdf" }),
      );
      resultUrlRef.current = url;
      setResultUrl(url);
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
        ? { ...current, phase: "cancelled", message: "OCR cancelled." }
        : null,
    );
  };

  return (
    <ToolShell
      title="OCR PDF"
      description="Recognize text locally with Tesseract.js and generate a searchable PDF with an invisible text layer."
      icon="ScanText"
      mode="browser"
      limits={
        <>
          Up to {CONVERSION_LIMITS.ocrMaxPages} pages and{" "}
          {formatBytes(PROCESSING_LIMITS.maxFileBytes)} per file. English
          language data is bundled locally; no cloud OCR is used.
        </>
      }
      aside={
        <>
          <Card>
            <h2 className="text-[13px] font-semibold text-text">What the output contains</h2>
            <ul className="mt-1.5 space-y-1 text-[11px] leading-relaxed text-muted">
              <li>A rendered page image for visual fidelity.</li>
              <li>An invisible, selectable OCR text layer.</li>
              <li>A separate UTF-8 text export.</li>
              <li>Original page order and dimensions.</li>
            </ul>
          </Card>
          <Card className="border-warning/30 bg-warning-soft/40">
            <h2 className="text-[13px] font-semibold text-text">Rasterized output</h2>
            <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
              OCR output is rasterized. It does not preserve original vector
              graphics or a prior selectable text layer; the invisible OCR text
              layer makes the result searchable. This is separate from the
              conversion/editor tools.
            </p>
          </Card>
        </>
      }
    >
      {result ? (
        <>
          <ConversionDownload
            output={{
              name: result.pdfName,
              mimeType: "application/pdf",
              size: result.pdfBytes.byteLength,
              objectUrl: resultUrl ?? undefined,
              files: [
                {
                  name: result.pdfName,
                  mimeType: "application/pdf",
                  bytes: result.pdfBytes,
                  size: result.pdfBytes.byteLength,
                },
                {
                  name: result.textName,
                  mimeType: "text/plain",
                  bytes: result.textBytes,
                  size: result.textBytes.byteLength,
                },
              ],
            }}
            onReset={clearAll}
            title="Searchable PDF is ready"
          />
          <ConversionSummary summary={result.summary} />
          <ConversionWarnings
            warnings={result.warnings.map((message, index) => ({
              code: `ocr-warning-${index}`,
              message,
            }))}
          />
          <Card>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[13px] font-semibold text-text">
                Recognized text preview
              </h2>
              <Badge tone="neutral">{result.pageResults.length} pages</Badge>
            </div>
            <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap rounded-[7px] bg-surface-2 p-3 text-[11px] leading-relaxed text-text">
              {result.text.slice(0, 12000) || "No text was recognized."}
            </pre>
          </Card>
        </>
      ) : null}
      {fileError ? <ConversionErrorPanel error={fileError} /> : null}
      {error ? <ConversionErrorPanel error={error} /> : null}
      {running && progress ? (
        <ConversionProgressPanel progress={progress} onCancel={cancel} />
      ) : null}

      {!input ? (
        <ToolStep
          step={1}
          title="Choose a PDF, PNG or JPEG"
          description="Scanned PDFs and image files are supported. TIFF is not decoded in this build."
        >
          <ConversionDropzone
            accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
            onFiles={(files) => void addFile(files)}
            disabled={loadingFile || running}
            title="Drop a document or image for OCR"
            hint="PDF, PNG or JPEG · processed locally"
            note="Tesseract language data is bundled · no cloud OCR"
            icon="ScanText"
            inputLabel="Choose a PDF or image for OCR"
          />
          {loadingFile ? (
            <p className="mt-2 text-[11.5px] text-muted">Reading input…</p>
          ) : null}
        </ToolStep>
      ) : (
        <>
          <PdfEditorToolbar>
            {input.kind === "pdf" ? (
              <PageNavigation
                pageNumber={pageNumber}
                pageCount={pageCount || input.selected?.pageCount || 1}
                onChange={setPageNumber}
              />
            ) : (
              <span className="text-[11px] text-muted">Image input · one page</span>
            )}
            {input.kind === "pdf" ? (
              <>
                <span className="mx-1 hidden h-5 w-px bg-border sm:block" />
                <ZoomControls
                  zoom={zoom}
                  onZoom={(next) => {
                    setFitWidth(false);
                    setZoom(next);
                  }}
                  fitWidth={fitWidth}
                  onFitWidth={setFitWidth}
                />
              </>
            ) : null}
            <span className="mx-1 hidden h-5 w-px bg-border sm:block" />
            <button
              type="button"
              onClick={clearAll}
              className={buttonClasses("ghost", "sm", "h-8 px-2 text-[11px]")}
            >
              Replace file
            </button>
          </PdfEditorToolbar>

          <div className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(0,1fr)_310px]">
            <div className="min-w-0">
              {input.kind === "pdf" && input.selected ? (
                <PdfDocumentViewer
                  file={input.file}
                  pageNumber={pageNumber}
                  zoom={zoom}
                  fitWidth={fitWidth}
                  onPageCount={setPageCount}
                />
              ) : (
                <Card>
                  <img
                    src={input.previewUrl}
                    alt={`OCR input ${input.file.name}`}
                    className="mx-auto max-h-[560px] w-auto max-w-full rounded-[6px] object-contain"
                  />
                  <p className="mt-2 text-[11px] text-faint">
                    {input.width} × {input.height} px · {formatBytes(input.file.size)}
                  </p>
                </Card>
              )}
            </div>
            <Card>
              <h2 className="text-[13px] font-semibold text-text">OCR settings</h2>
              <div className="mt-2 space-y-2.5">
                <OptionField label="Language">
                  <select
                    value={language}
                    onChange={(event) => setLanguage(event.target.value)}
                    className="h-8 w-full rounded-[6px] border border-border bg-surface px-1.5 text-[11px] text-text outline-none focus:border-accent/50"
                  >
                    {OCR_LANGUAGES.map((item) => (
                      <option key={item.code} value={item.code}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </OptionField>
                <OptionField
                  label="Rendering resolution"
                  hint="Higher DPI improves detail but increases CPU and memory."
                >
                  <SegmentedOptions
                    label="OCR resolution"
                    value={String(dpi)}
                    onChange={(value) => setDpi(Number(value) as 150 | 200 | 300)}
                    options={[
                      { value: "150", label: "150 DPI" },
                      { value: "200", label: "200 DPI" },
                      { value: "300", label: "300 DPI" },
                    ]}
                  />
                </OptionField>
                <ConversionNote>
                  English OCR data is loaded from `/tesseract` in the local APOS
                  app. No document or image leaves this browser tab.
                </ConversionNote>
                {input.kind === "pdf" ? (
                  <div className="rounded-[7px] border border-border bg-surface-2 p-2.5">
                    <PdfPageSelection
                      pageCount={pageCount || input.selected?.pageCount || 1}
                      selected={pages}
                      onChange={setPages}
                      label="OCR pages"
                      disabled={running}
                    />
                  </div>
                ) : null}
              </div>
            </Card>
          </div>

          <ConversionPrivacyDisclosure mode="browser">
            <p className="mt-1.5 text-[10.5px] text-faint">
              Tesseract.js and its WASM core/language data are bundled as local
              application assets. No CDN or OCR endpoint is contacted.
            </p>
          </ConversionPrivacyDisclosure>

          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[13px] font-medium text-text">
                  Run local OCR
                </p>
                <p className="mt-0.5 text-[11.5px] text-muted">
                  {pages.size} page(s) selected · searchable PDF + TXT output
                </p>
              </div>
              <button
                type="button"
                onClick={() => void run()}
                disabled={running || pages.size === 0}
                className={buttonClasses("primary", "md")}
              >
                <Icon name="ScanText" className="size-4" />
                Start OCR
              </button>
            </div>
          </Card>
        </>
      )}
    </ToolShell>
  );
}
