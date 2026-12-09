import { useMemo, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { buttonClasses } from "@/components/ui/Button";
import { ToolShell, ToolStep } from "@/components/processing/ToolShell";
import { PdfDropzone } from "@/components/files/PdfDropzone";
import { PdfThumbnailGrid } from "@/components/pdf-preview/PdfThumbnailGrid";
import { DownloadPanel } from "@/components/downloads/DownloadPanel";
import { ProcessingProgressPanel } from "@/components/processing/ProcessingProgressPanel";
import { ToolErrorPanel } from "@/components/processing/ToolErrorPanel";
import { ConversionErrorPanel } from "@/components/conversion/ConversionError";
import { usePdfJob } from "@/core/engine/usePdfJob";
import { toConversionError } from "@/core/conversion/conversion-errors";
import { PROCESSING_LIMITS, formatBytes } from "@/core/engine/processing-limits";
import { inspectSelectedPdf, toProcessingInput, type SelectedPdf } from "@/core/pdf/selected-pdf";
import {
  PageCountPreview,
  PageOpsFileCard,
  PageOpsPrivacyNote,
  PageSelectionToolbar,
} from "./PageOpsShared";

export function DeletePagesTool() {
  const [selected, setSelected] = useState<SelectedPdf | null>(null);
  const [selectedPages, setSelectedPages] = useState<Set<number>>(new Set());
  const [loadingFile, setLoadingFile] = useState(false);
  const [fileError, setFileError] = useState<ReturnType<typeof toConversionError> | null>(null);
  const { run, cancel, reset, running, progress, error, result } = usePdfJob();

  const pageCount = selected?.pageCount ?? 0;
  const remaining = pageCount - selectedPages.size;
  const tooManyOutput = remaining > PROCESSING_LIMITS.maxPageOpsOutput;

  const orderedSelection = useMemo(
    () => [...selectedPages].sort((left, right) => left - right),
    [selectedPages],
  );

  const addFile = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setLoadingFile(true);
    setFileError(null);
    reset();
    try {
      const inspected = await inspectSelectedPdf(file);
      setSelected(inspected);
      setSelectedPages(new Set());
    } catch (cause) {
      setSelected(null);
      setSelectedPages(new Set());
      setFileError(toConversionError(cause));
    } finally {
      setLoadingFile(false);
    }
  };

  const clearAll = () => {
    reset();
    setSelected(null);
    setSelectedPages(new Set());
    setFileError(null);
  };

  const togglePage = (pageNumber: number) => {
    setSelectedPages((current) => {
      const next = new Set(current);
      if (next.has(pageNumber)) next.delete(pageNumber);
      else next.add(pageNumber);
      return next;
    });
  };

  const selectAll = () => {
    setSelectedPages(new Set(Array.from({ length: pageCount }, (_, index) => index + 1)));
  };

  const deleteSelected = async () => {
    if (!selected) return;
    if (orderedSelection.length === 0) {
      setFileError(toConversionError(new Error("Select at least one page to delete.")));
      return;
    }
    if (remaining === 0) {
      setFileError(toConversionError(new Error("Keep at least one page. Deleting every page is not allowed.")));
      return;
    }
    if (tooManyOutput) {
      setFileError(
        toConversionError(
          new Error(
            `This document would still have ${remaining} pages. The output limit is ${PROCESSING_LIMITS.maxPageOpsOutput}.`,
          ),
        ),
      );
      return;
    }
    try {
      const input = await toProcessingInput(selected);
      await run("delete-pages", [input], {
        pages: orderedSelection.map((pageNumber) => pageNumber - 1),
      });
    } catch (cause) {
      setFileError(toConversionError(cause));
    }
  };

  return (
    <ToolShell
      title="Delete PDF Pages"
      description="Select pages to remove, keep the remaining pages in their original order, and download a clean PDF."
      icon="Trash2"
      mode="browser"
      limits={
        <>
          Up to {formatBytes(PROCESSING_LIMITS.maxFileBytes)} and{" "}
          {PROCESSING_LIMITS.maxPageOpsOutput} remaining pages. The source document
          is never changed.
        </>
      }
      aside={
        <>
          <PageOpsPrivacyNote />
          <Card>
            <h2 className="text-[14px] font-semibold text-text">Safety rules</h2>
            <ul className="mt-1.5 space-y-1 text-[12.5px] leading-relaxed text-muted">
              <li>At least one page must remain.</li>
              <li>Page content and the order of the remaining pages are preserved.</li>
              <li>Password-protected PDFs must be unlocked first.</li>
              <li>Only the selected pages are removed; the source file is untouched.</li>
            </ul>
          </Card>
        </>
      }
    >
      {result ? (
        <DownloadPanel
          files={result.files}
          onReset={clearAll}
          title="Page-reduced PDF is ready"
        />
      ) : null}
      {fileError ? <ConversionErrorPanel error={fileError} /> : null}
      {error ? <ToolErrorPanel error={error} /> : null}
      {running && progress ? (
        <ProcessingProgressPanel progress={progress} onCancel={cancel} />
      ) : null}

      {!selected ? (
        <ToolStep
          step={1}
          title="Choose a PDF"
          description="The file is read locally. No upload is required."
        >
          <PdfDropzone
            onFiles={(files) => void addFile(files)}
            disabled={loadingFile || running}
            title="Drop a PDF to remove pages"
            hint="Choose a PDF from your device"
          />
          {loadingFile ? (
            <p className="mt-2 text-[12.5px] text-muted">Reading PDF.</p>
          ) : null}
        </ToolStep>
      ) : (
        <>
          <PageOpsFileCard selected={selected} onReplace={clearAll} disabled={running} />
          <PageSelectionToolbar
            pageCount={pageCount}
            selectedCount={selectedPages.size}
            onSelectAll={selectAll}
            onClear={() => setSelectedPages(new Set())}
            disabled={running}
            previewLimit={PROCESSING_LIMITS.maxThumbnails}
          />
          <PageCountPreview
            before={pageCount}
            after={remaining}
            action="After deleting the selected pages"
          />
          <Card>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[14px] font-semibold text-text">Choose pages to delete</h2>
                <p className="mt-0.5 text-[12.5px] text-muted">
                  Selected pages are highlighted. Page numbers refer to the original PDF.
                </p>
              </div>
              <span className="text-[12px] text-faint">
                {selectedPages.size} selected · {remaining} remaining
              </span>
            </div>
            <PdfThumbnailGrid
              file={selected.file}
              maxPages={PROCESSING_LIMITS.maxThumbnails}
              selected={selectedPages}
              onToggle={togglePage}
              compact
              label="Select pages to delete"
            />
          </Card>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void deleteSelected()}
              disabled={
                running ||
                selectedPages.size === 0 ||
                remaining === 0 ||
                tooManyOutput
              }
              className={buttonClasses("primary", "md")}
            >
              <Icon name="Trash2" className="size-4" />
              Delete selected pages
            </button>
            {tooManyOutput ? (
              <p className="text-[12.5px] text-danger">
                This result would exceed the {PROCESSING_LIMITS.maxPageOpsOutput}-page output limit.
              </p>
            ) : null}
          </div>
        </>
      )}
    </ToolShell>
  );
}
