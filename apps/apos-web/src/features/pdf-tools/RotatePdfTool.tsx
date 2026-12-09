import { useMemo, useState } from "react";
import { ToolShell, ToolStep } from "@/components/processing/ToolShell";
import { PdfDropzone } from "@/components/files/PdfDropzone";
import { PdfThumbnailGrid } from "@/components/pdf-preview/PdfThumbnailGrid";
import { ProcessingProgressPanel } from "@/components/processing/ProcessingProgressPanel";
import { ToolErrorPanel } from "@/components/processing/ToolErrorPanel";
import { DownloadPanel } from "@/components/downloads/DownloadPanel";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { buttonClasses } from "@/components/ui/Button";
import { formatBytes } from "@/core/engine/processing-limits";
import {
  ProcessingError,
  toProcessingError,
} from "@/core/engine/processing-errors";
import { usePdfJob } from "@/core/engine/usePdfJob";
import {
  inspectSelectedPdf,
  toProcessingInput,
  type SelectedPdf,
} from "@/core/pdf/selected-pdf";

const ROTATIONS = [90, 180, 270] as const;

export function RotatePdfTool() {
  const [selected, setSelected] = useState<SelectedPdf | null>(null);
  const [selectedPages, setSelectedPages] = useState<Set<number>>(new Set());
  const [rotations, setRotations] = useState<Record<number, number>>({});
  const [loadingFile, setLoadingFile] = useState(false);
  const [selectionError, setSelectionError] =
    useState<ProcessingError | null>(null);
  const { run, cancel, reset, running, progress, error, result } = usePdfJob();

  const baseRotations = useMemo(() => {
    const map: Record<number, number> = {};
    selected?.inspection.pages.forEach((page) => {
      map[page.index + 1] = page.rotation;
    });
    return map;
  }, [selected]);

  const rotationLabels = useMemo(() => {
    if (!selected) return {};
    const map: Record<number, number> = {};
    for (let page = 1; page <= selected.pageCount; page += 1) {
      map[page] = (baseRotations[page] ?? 0) + (rotations[page] ?? 0);
    }
    return map;
  }, [selected, baseRotations, rotations]);

  const hasChanges = Object.values(rotations).some((value) => value % 360 !== 0);

  const addFile = async (incoming: File[]) => {
    const file = incoming[0];
    if (!file) return;
    setLoadingFile(true);
    setSelectionError(null);
    reset();
    setSelectedPages(new Set());
    setRotations({});
    try {
      setSelected(await inspectSelectedPdf(file));
    } catch (cause) {
      setSelectionError(toProcessingError(cause));
      setSelected(null);
    } finally {
      setLoadingFile(false);
    }
  };

  const applyToPages = (pages: number[], delta: number) => {
    setRotations((current) => {
      const next = { ...current };
      for (const page of pages) {
        next[page] = ((next[page] ?? 0) + delta + 360) % 360;
      }
      return next;
    });
  };

  const rotateSelected = (delta: number) => {
    if (!selected || selectedPages.size === 0) {
      setSelectionError(
        new ProcessingError(
          "no-pages",
          "Select at least one page first, or use a rotate-all control.",
        ),
      );
      return;
    }
    setSelectionError(null);
    applyToPages([...selectedPages].sort((a, b) => a - b), delta);
  };

  const togglePage = (page: number) => {
    setSelectedPages((current) => {
      const next = new Set(current);
      if (next.has(page)) next.delete(page);
      else next.add(page);
      return next;
    });
  };

  const handleRotate = async () => {
    if (!selected) return;
    if (!hasChanges) {
      setSelectionError(
        new ProcessingError(
          "no-pages",
          "Rotate at least one page before generating the PDF.",
        ),
      );
      return;
    }
    setSelectionError(null);
    try {
      const input = await toProcessingInput(selected);
      // The UI stores 1-based page keys; the worker contract uses 0-based
      // page indices. Convert at the boundary.
      const workerRotations = Object.fromEntries(
        Object.entries(rotations).map(([page, angle]) => [
          Number(page) - 1,
          angle,
        ]),
      );
      await run("rotate", [input], { rotations: workerRotations });
    } catch (cause) {
      setSelectionError(toProcessingError(cause));
    }
  };

  const handleReset = () => {
    setSelected(null);
    setSelectedPages(new Set());
    setRotations({});
    setSelectionError(null);
    reset();
  };

  return (
    <ToolShell
      title="Rotate PDF"
      description="Correct page orientation without rasterizing. Rotate every page, selected pages, or one page at a time."
      icon="RotateCw"
      aside={
        <Card>
          <h2 className="text-[13px] font-semibold text-text">Rotation rules</h2>
          <ul className="mt-2 space-y-1.5 text-[11.5px] leading-relaxed text-muted">
            <li>Rotation is applied to page geometry; text stays selectable.</li>
            <li>Select pages by clicking their previews.</li>
            <li>Individual rotate buttons apply a further 90°.</li>
            <li>The original PDF is unchanged.</li>
          </ul>
        </Card>
      }
    >
      {result ? (
        <DownloadPanel
          files={result.files}
          onReset={handleReset}
          title="Rotated PDF is ready"
        />
      ) : null}
      {selectionError ? <ToolErrorPanel error={selectionError} /> : null}
      {error ? <ToolErrorPanel error={error} /> : null}
      {running && progress ? (
        <ProcessingProgressPanel progress={progress} onCancel={cancel} />
      ) : null}

      <ToolStep
        step={1}
        title="Choose a PDF"
        description="The current orientation of every page is read from the PDF."
      >
        {!selected ? (
          <PdfDropzone
            onFiles={(incoming) => void addFile(incoming)}
            disabled={loadingFile || running}
            title="Drop a PDF to rotate"
            hint="Choose a PDF from your device"
          />
        ) : (
          <div className="flex flex-wrap items-center gap-3 rounded-[9px] border border-border bg-surface-2 px-3 py-2.5">
            <Icon name="FileText" className="size-4 text-muted" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12.5px] font-medium text-text">
                {selected.name}
              </p>
              <p className="text-[11px] text-faint">
                {selected.pageCount} pages · {formatBytes(selected.size)}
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
          <p className="mt-2 text-[11.5px] text-muted">Reading PDF…</p>
        ) : null}
      </ToolStep>

      {selected ? (
        <>
          <ToolStep
            step={2}
            title="Rotate pages"
            description="Select pages for bulk changes, or use the rotate button on any thumbnail."
          >
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectionError(null);
                  applyToPages(
                    Array.from({ length: selected.pageCount }, (_, i) => i + 1),
                    90,
                  );
                }}
                className={buttonClasses("secondary", "sm")}
              >
                <Icon name="RotateCw" className="size-3.5" />
                All +90°
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectionError(null);
                  applyToPages(
                    Array.from({ length: selected.pageCount }, (_, i) => i + 1),
                    180,
                  );
                }}
                className={buttonClasses("secondary", "sm")}
              >
                All +180°
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectionError(null);
                  applyToPages(
                    Array.from({ length: selected.pageCount }, (_, i) => i + 1),
                    270,
                  );
                }}
                className={buttonClasses("secondary", "sm")}
              >
                All +270°
              </button>
              <span className="mx-1 hidden h-5 w-px bg-border sm:block" />
              {ROTATIONS.map((angle) => (
                <button
                  key={angle}
                  type="button"
                  onClick={() => rotateSelected(angle)}
                  disabled={selectedPages.size === 0}
                  className={buttonClasses("secondary", "sm")}
                >
                  Selected +{angle}°
                </button>
              ))}
              <button
                type="button"
                onClick={() => setRotations({})}
                disabled={!hasChanges || running}
                className={buttonClasses("ghost", "sm")}
              >
                Reset
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2 text-[11.5px] text-muted">
              <span>
                {selectedPages.size
                  ? `${selectedPages.size} page${selectedPages.size === 1 ? "" : "s"} selected`
                  : "No pages selected"}
              </span>
              <button
                type="button"
                onClick={() =>
                  setSelectedPages(
                    new Set(
                      Array.from({ length: selected.pageCount }, (_, i) => i + 1),
                    ),
                  )
                }
                className="font-medium text-accent hover:underline"
              >
                Select all
              </button>
              <button
                type="button"
                onClick={() => setSelectedPages(new Set())}
                className="font-medium text-muted hover:text-text"
              >
                Clear
              </button>
            </div>

            <div className="mt-4">
              <PdfThumbnailGrid
                file={selected.file}
                selected={selectedPages}
                onToggle={togglePage}
                rotations={rotations}
                rotationLabels={rotationLabels}
                onRotate={(page) => {
                  setSelectionError(null);
                  applyToPages([page], 90);
                }}
                label="Click a page to select it; use the corner button to rotate one page"
              />
            </div>
            {hasChanges ? (
              <p className="mt-2 text-[11.5px] text-faint">
                Changed pages:{" "}
                {Object.entries(rotations)
                  .filter(([, value]) => value % 360 !== 0)
                  .map(([page]) => page)
                  .join(", ")}
              </p>
            ) : null}
          </ToolStep>

          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[13px] font-medium text-text">
                  Generate rotated PDF
                </p>
                <p className="mt-0.5 text-[11.5px] text-muted">
                  Page content is preserved; only its orientation changes.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleRotate()}
                disabled={running || !hasChanges}
                className={buttonClasses("primary", "md")}
              >
                <Icon name="RotateCw" className="size-4" />
                Rotate PDF
              </button>
            </div>
          </Card>
        </>
      ) : null}
    </ToolShell>
  );
}
