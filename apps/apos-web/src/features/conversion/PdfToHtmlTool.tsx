import { useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { buttonClasses } from "@/components/ui/Button";
import { ToolShell, ToolStep } from "@/components/processing/ToolShell";
import { ConversionDropzone } from "@/components/conversion/ConversionDropzone";
import { ConversionDownload } from "@/components/conversion/ConversionDownload";
import { ConversionErrorPanel } from "@/components/conversion/ConversionError";
import { ConversionProgressPanel } from "@/components/conversion/ConversionProgress";
import { ConversionSummary } from "@/components/conversion/ConversionSummary";
import { ConversionWarnings } from "@/components/conversion/ConversionWarnings";
import {
  ConversionNote,
  OptionField,
  SegmentedOptions,
  ToggleOption,
} from "@/components/conversion/ConversionOptions";
import { ConversionPrivacyDisclosure } from "@/components/conversion/ConversionPrivacyDisclosure";
import {
  ConversionError,
  toConversionError,
} from "@/core/conversion/conversion-errors";
import { CONVERSION_LIMITS } from "@/core/conversion/conversion-limits";
import type { ConversionProgress } from "@/core/conversion/conversion-types";
import { formatBytes } from "@/core/engine/processing-limits";
import { ProcessingError } from "@/core/engine/processing-errors";
import { parseRangeList } from "@/core/pdf/page-ranges";
import {
  inspectSelectedPdf,
  type SelectedPdf,
} from "@/core/pdf/selected-pdf";
import {
  convertPdfToHtml,
  type PdfHtmlResult,
} from "@/core/html/pdf-html";
import type {
  HeaderFooterMode,
  PageMarkerMode,
} from "@/core/markdown/pdf-markdown-types";

function htmlError(cause: unknown): ConversionError {
  if (cause instanceof ConversionError) return cause;
  if (cause instanceof ProcessingError) {
    const hideDetail = [
      "encrypted-pdf",
      "invalid-pdf",
      "invalid-signature",
      "file-too-large",
      "page-limit",
      "no-pages",
    ].includes(cause.code);
    return new ConversionError(
      cause.code,
      cause.message,
      hideDetail ? undefined : cause.detail,
    );
  }
  return toConversionError(cause);
}

export function PdfToHtmlTool() {
  const [selected, setSelected] = useState<SelectedPdf | null>(null);
  const [pageRange, setPageRange] = useState("");
  const [detectHeadings, setDetectHeadings] = useState(true);
  const [pageMarkerMode, setPageMarkerMode] = useState<PageMarkerMode>("comments");
  const [detectTables, setDetectTables] = useState(true);
  const [preserveLinks, setPreserveLinks] = useState(true);
  const [includeImageReferences, setIncludeImageReferences] = useState(true);
  const [headerFooterMode, setHeaderFooterMode] = useState<HeaderFooterMode>("preserve");
  const [reading, setReading] = useState(false);
  const [running, setRunning] = useState(false);
  const [fileError, setFileError] = useState<ConversionError | null>(null);
  const [error, setError] = useState<ConversionError | null>(null);
  const [progress, setProgress] = useState<ConversionProgress | null>(null);
  const [result, setResult] = useState<PdfHtmlResult | null>(null);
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

  const clearResult = () => {
    abortRef.current?.abort();
    clearObjectUrl();
    setResult(null);
    setError(null);
    setProgress(null);
    setRunning(false);
  };

  const resetAll = () => {
    clearResult();
    setSelected(null);
    setPageRange("");
    setFileError(null);
  };

  const selectFile = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    resetAll();
    setReading(true);
    try {
      if (file.size > CONVERSION_LIMITS.pdfToHtmlMaxBytes) {
        throw new ConversionError(
          "file-too-large",
          `PDF to HTML supports files up to ${formatBytes(CONVERSION_LIMITS.pdfToHtmlMaxBytes)}.`,
        );
      }
      const inspected = await inspectSelectedPdf(file);
      if (inspected.pageCount > CONVERSION_LIMITS.pdfToHtmlMaxPages) {
        throw new ConversionError(
          "page-limit",
          `This PDF has ${inspected.pageCount} pages. PDF to HTML supports up to ${CONVERSION_LIMITS.pdfToHtmlMaxPages} pages.`,
        );
      }
      setSelected(inspected);
      setPageRange(inspected.pageCount === 1 ? "1" : `1-${inspected.pageCount}`);
    } catch (cause) {
      setFileError(htmlError(cause));
    } finally {
      setReading(false);
    }
  };

  const resolvePages = (): number[] => {
    if (!selected) return [];
    if (!pageRange.trim()) {
      return Array.from({ length: selected.pageCount }, (_, index) => index + 1);
    }
    const parsed = parseRangeList(pageRange, selected.pageCount).flat();
    const unique = [...new Set(parsed)].sort((a, b) => a - b);
    if (unique.length === 0) {
      throw new ConversionError("no-pages", "Select at least one page.");
    }
    return unique;
  };

  const run = async () => {
    if (!selected) return;
    clearResult();
    let pages: number[];
    try {
      pages = resolvePages();
    } catch (cause) {
      setError(htmlError(cause));
      return;
    }
    setRunning(true);
    setProgress({
      phase: "preparing",
      percent: 1,
      message: "Preparing browser-local PDF to HTML conversion.",
    });
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const next = await convertPdfToHtml(
        selected.file,
        {
          pages,
          detectHeadings,
          pageMarkerMode,
          detectTables,
          preserveLinks,
          includeImageReferences,
          headerFooterMode,
        },
        { signal: controller.signal, onProgress: setProgress },
      );
      const url = URL.createObjectURL(
        new Blob([next.bytes as BlobPart], { type: next.mimeType }),
      );
      objectUrlRef.current = url;
      setObjectUrl(url);
      setResult(next);
    } catch (cause) {
      setError(htmlError(cause));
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
        ? { ...current, phase: "cancelled", message: "Conversion cancelled." }
        : null,
    );
  };

  return (
    <ToolShell
      title="PDF to HTML"
      description="Convert selectable PDF text into safe, semantic HTML with headings, paragraphs, lists, tables, links, page sections and image references. Everything runs in this browser tab."
      icon="FileText"
      mode="browser"
      limits={
        <>
          Up to {formatBytes(CONVERSION_LIMITS.pdfToHtmlMaxBytes)} and{" "}
          {CONVERSION_LIMITS.pdfToHtmlMaxPages} pages. The PDF never leaves this tab.
        </>
      }
      aside={
        <>
          <Card>
            <h2 className="text-[14px] font-semibold text-text">What is preserved</h2>
            <ul className="mt-1.5 space-y-1 text-[12.5px] leading-relaxed text-muted">
              <li>Semantic headings, paragraphs and page sections.</li>
              <li>Ordered, unordered and nested lists.</li>
              <li>Simple tables with header/body markup.</li>
              <li>Safe HTTP, HTTPS and mailto links.</li>
              <li>Image references and source-page markers.</li>
              <li>Readable screen and print CSS.</li>
            </ul>
          </Card>
          <Card className="border-warning/30 bg-warning-soft/40">
            <h2 className="text-[14px] font-semibold text-text">What is approximate</h2>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">
              HTML is a semantic reconstruction, not a visual PDF replica.
              Reading order, headings, columns, lists and tables are heuristic.
              Scanned pages require OCR.
            </p>
          </Card>
          <Card className="border-warning/30 bg-warning-soft/40">
            <h2 className="text-[14px] font-semibold text-text">Safe output</h2>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">
              Document text is HTML-escaped. Unsafe link schemes are dropped.
              The preview is sandboxed and generated scripts, iframes and
              objects are rejected. No external CSS, scripts or images are used.
            </p>
          </Card>
          <Card>
            <h2 className="text-[14px] font-semibold text-text">Privacy</h2>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">
              PDF.js parses the file in this tab. No PDF bytes, extracted text
              or HTML are uploaded to APOS, an external service or an AI provider.
            </p>
          </Card>
        </>
      }
    >
      {fileError ? <ConversionErrorPanel error={fileError} /> : null}
      {error ? <ConversionErrorPanel error={error} /> : null}

      {!selected ? (
        <ToolStep
          step={1}
          title="Choose a PDF"
          description="APOS checks the PDF signature, size and page count, then extracts text locally with PDF.js."
        >
          <ConversionDropzone
            accept=".pdf,application/pdf"
            onFiles={(files) => void selectFile(files)}
            disabled={reading || running}
            title="Drop a PDF to convert to HTML"
            hint="PDF only — browser-local"
            note="No upload — no OCR — no AI"
            icon="FileText"
            inputLabel="Choose a PDF to convert to HTML"
          />
          {reading ? (
            <p className="mt-2 text-[12.5px] text-muted">Checking the PDF.</p>
          ) : null}
        </ToolStep>
      ) : (
        <>
          <Card>
            <div className="flex flex-wrap items-start gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-[8px] border border-border bg-surface-2 text-muted">
                <Icon name="FileText" className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-medium text-text">
                  {selected.name}
                </p>
                <p className="mt-0.5 text-[12.5px] text-muted">
                  {formatBytes(selected.size)} · {selected.pageCount} page
                  {selected.pageCount === 1 ? "" : "s"} · PDF {selected.pdfVersion}
                </p>
              </div>
              <button
                type="button"
                onClick={resetAll}
                disabled={running}
                className="text-[12.5px] font-medium text-accent hover:underline disabled:opacity-50"
              >
                Replace / reset
              </button>
            </div>
          </Card>

          {result ? (
            <>
              <ConversionDownload
                output={{
                  name: result.name,
                  mimeType: result.mimeType,
                  size: result.bytes.byteLength,
                  objectUrl: objectUrl ?? undefined,
                }}
                onReset={resetAll}
                title="HTML is ready"
              />
              <ConversionSummary summary={result.summary} title="Conversion summary" />
              <ConversionWarnings warnings={result.warnings} />

              <Card>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[14px] font-semibold text-text">
                      HTML preview
                    </h2>
                    <p className="mt-0.5 text-[12px] text-muted">
                      Sandboxed preview. Generated scripts and external resources
                      are blocked.
                    </p>
                  </div>
                  <Badge tone="neutral">Safe preview</Badge>
                </div>
                <iframe
                  title="Safe HTML preview"
                  sandbox=""
                  srcDoc={result.html}
                  className="mt-2 h-[32rem] w-full rounded-[7px] border border-border bg-white"
                />
              </Card>

              <Card>
                <h2 className="text-[14px] font-semibold text-text">Source page map</h2>
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full min-w-[32rem] border-collapse text-[12.5px]">
                    <thead className="bg-surface-2 text-left text-[11.5px] uppercase tracking-wide text-faint">
                      <tr>
                        <th className="border border-border px-2 py-1.5">Page</th>
                        <th className="border border-border px-2 py-1.5">Blocks</th>
                        <th className="border border-border px-2 py-1.5">Characters</th>
                        <th className="border border-border px-2 py-1.5">Tables</th>
                        <th className="border border-border px-2 py-1.5">Images</th>
                        <th className="border border-border px-2 py-1.5">Layout</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.pageMap.map((entry) => (
                        <tr key={entry.page}>
                          <td className="border border-border px-2 py-1.5 font-medium text-text">
                            {entry.page}
                          </td>
                          <td className="border border-border px-2 py-1.5 text-muted">
                            {entry.blocks}
                          </td>
                          <td className="border border-border px-2 py-1.5 text-muted">
                            {entry.characters.toLocaleString()}
                          </td>
                          <td className="border border-border px-2 py-1.5 text-muted">
                            {entry.tables}
                          </td>
                          <td className="border border-border px-2 py-1.5 text-muted">
                            {entry.images}
                          </td>
                          <td className="border border-border px-2 py-1.5 text-muted">
                            {entry.empty
                              ? "No text"
                              : entry.columns === 2
                                ? "Two columns"
                                : "Single column"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            </>
          ) : (
            <>
              <ToolStep
                step={2}
                title="Conversion settings"
                description="HTML is generated entirely in this browser. No backend or AI path is offered."
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <OptionField
                    label="Page range"
                    hint="Examples: 1-3,5. Leave blank for all pages."
                  >
                    <input
                      value={pageRange}
                      onChange={(event) => setPageRange(event.target.value)}
                      placeholder="1-5, 8"
                      disabled={running}
                      className="mt-1 h-9 w-full rounded-[7px] border border-border bg-surface px-2.5 font-mono text-[13px] text-text outline-none focus:border-accent/50"
                    />
                  </OptionField>
                  <OptionField label="Page markers">
                    <SegmentedOptions
                      label="Page marker mode"
                      value={pageMarkerMode}
                      onChange={(value) => {
                        setPageMarkerMode(value as PageMarkerMode);
                        setResult(null);
                      }}
                      options={[
                        { value: "comments", label: "Comments", hint: "Invisible" },
                        { value: "visible", label: "Visible", hint: "Page label" },
                        { value: "none", label: "None", hint: "No markers" },
                      ]}
                    />
                  </OptionField>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <ToggleOption
                    checked={detectHeadings}
                    onChange={(checked) => {
                      setDetectHeadings(checked);
                      setResult(null);
                    }}
                    label="Detect headings"
                    hint="H1-H3 from relative text size; uncertain lines stay paragraphs."
                  />
                  <ToggleOption
                    checked={detectTables}
                    onChange={(checked) => {
                      setDetectTables(checked);
                      setResult(null);
                    }}
                    label="Detect simple tables"
                    hint="Only consistent geometry is converted; otherwise text is preserved."
                  />
                  <ToggleOption
                    checked={preserveLinks}
                    onChange={(checked) => {
                      setPreserveLinks(checked);
                      setResult(null);
                    }}
                    label="Preserve safe links"
                    hint="HTTP, HTTPS and mailto only. Unsafe schemes are dropped."
                  />
                  <ToggleOption
                    checked={includeImageReferences}
                    onChange={(checked) => {
                      setIncludeImageReferences(checked);
                      setResult(null);
                    }}
                    label="Include images"
                    hint="Embedded images are extracted and exported with the document; undecodable ones are listed as references."
                  />
                  <ToggleOption
                    checked={headerFooterMode === "flag"}
                    onChange={(checked) => {
                      setHeaderFooterMode(checked ? "flag" : "preserve");
                      setResult(null);
                    }}
                    label="Flag repeated headers/footers"
                    hint="Content is preserved; APOS only adds a warning."
                  />
                </div>
                <div className="mt-3">
                  <ConversionNote>
                    Output is semantic HTML with page sections, not a visual PDF
                    replica. Scanned PDFs require OCR.
                  </ConversionNote>
                </div>
              </ToolStep>

              <ConversionPrivacyDisclosure mode="browser">
                <p className="mt-1.5 text-[11.5px] text-faint">
                  PDF.js runs in this tab with the bundled worker. No PDF bytes,
                  text or HTML are sent to APOS or an external service.
                </p>
              </ConversionPrivacyDisclosure>

              <Card>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[14px] font-medium text-text">
                      Convert this PDF to HTML
                    </p>
                    <p className="mt-0.5 text-[12.5px] text-muted">
                      {pageRange.trim()
                        ? `Pages: ${pageRange}`
                        : `All ${selected.pageCount} pages`}{" "}
                      · page markers {pageMarkerMode}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void run()}
                    disabled={running}
                    className={buttonClasses("primary", "md")}
                  >
                    <Icon name="FileText" className="size-4" />
                    Convert to HTML
                  </button>
                </div>
              </Card>
            </>
          )}

          {running && progress ? (
            <ConversionProgressPanel progress={progress} onCancel={cancel} />
          ) : null}
        </>
      )}
    </ToolShell>
  );
}
