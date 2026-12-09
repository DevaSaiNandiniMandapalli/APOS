import { useEffect, useMemo, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { Badge } from "@/components/ui/Badge";
import { buttonClasses } from "@/components/ui/Button";
import { ToolShell, ToolStep } from "@/components/processing/ToolShell";
import { PdfDropzone } from "@/components/files/PdfDropzone";
import { DownloadPanel } from "@/components/downloads/DownloadPanel";
import { ProcessingProgressPanel } from "@/components/processing/ProcessingProgressPanel";
import { ToolErrorPanel } from "@/components/processing/ToolErrorPanel";
import { ConversionErrorPanel } from "@/components/conversion/ConversionError";
import { ConversionPrivacyDisclosure } from "@/components/conversion/ConversionPrivacyDisclosure";
import { ConversionNote } from "@/components/conversion/ConversionOptions";
import {
  EditorStatusCard,
  UndoRedoButtons,
} from "@/components/pdf-editor/PdfEditorChrome";
import { usePdfThumbnails } from "@/components/pdf-preview/usePdfThumbnails";
import { usePdfJob } from "@/core/engine/usePdfJob";
import { toConversionError } from "@/core/conversion/conversion-errors";
import { useEditorHistory, useUnsavedChangesWarning } from "@/core/editor/useEditorHistory";
import { PROCESSING_LIMITS, formatBytes } from "@/core/engine/processing-limits";
import { inspectSelectedPdf, type SelectedPdf } from "@/core/pdf/selected-pdf";
import type { ReorderEntry } from "@/core/pdf/pdf-editor-types";

interface OrderItem {
  id: string;
  sourceIndex: number;
  rotation: number;
}

function initialOrder(pageCount: number): OrderItem[] {
  return Array.from({ length: pageCount }, (_, index) => ({
    id: `page-${index}-${crypto.randomUUID()}`,
    sourceIndex: index,
    rotation: 0,
  }));
}

export function ReorderPagesTool() {
  const [selected, setSelected] = useState<SelectedPdf | null>(null);
  const [loadingFile, setLoadingFile] = useState(false);
  const [fileError, setFileError] = useState<ReturnType<typeof toConversionError> | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const history = useEditorHistory<OrderItem[]>([]);
  useUnsavedChangesWarning(Boolean(selected) && history.canUndo);
  const { run, cancel, reset, running, progress, error, result } = usePdfJob();
  const { thumbnails } = usePdfThumbnails(selected?.file ?? null, 80);

  const thumbnailMap = useMemo(
    () => new Map(thumbnails.map((thumb) => [thumb.pageNumber - 1, thumb.src])),
    [thumbnails],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && /INPUT|TEXTAREA|SELECT/.test(target.tagName)) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) history.redo();
        else history.undo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [history]);

  const addFile = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setLoadingFile(true);
    setFileError(null);
    reset();
    try {
      const inspected = await inspectSelectedPdf(file);
      setSelected(inspected);
      history.reset(initialOrder(inspected.pageCount));
      setSelectedIds(new Set());
    } catch (cause) {
      setSelected(null);
      setFileError(toConversionError(cause));
    } finally {
      setLoadingFile(false);
    }
  };

  const clearAll = () => {
    if (history.present.length > 0 && selected) {
      const accepted = window.confirm(
        "Discard the current page order and choose another PDF?",
      );
      if (!accepted) return;
    }
    reset();
    setSelected(null);
    history.reset([]);
    setSelectedIds(new Set());
    setFileError(null);
  };

  const toggleSelected = (id: string) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectedItems = () =>
    history.present.filter((item) => selectedIds.has(item.id));

  const moveSelected = (delta: -1 | 1) => {
    if (selectedIds.size === 0) return;
    history.set(
      (() => {
        const next = [...history.present];
        const indices = next
          .map((item, index) => ({ item, index }))
          .filter(({ item }) => selectedIds.has(item.id))
          .map(({ index }) => index);
        const ordered = delta < 0 ? indices : [...indices].reverse();
        for (const index of ordered) {
          const target = index + delta;
          if (target < 0 || target >= next.length) continue;
          if (selectedIds.has(next[target].id)) continue;
          [next[index], next[target]] = [next[target], next[index]];
        }
        return next;
      })(),
    );
  };

  const moveSelectedTo = (where: "start" | "end") => {
    if (selectedIds.size === 0) return;
    const chosen = selectedItems();
    const rest = history.present.filter((item) => !selectedIds.has(item.id));
    history.set(where === "start" ? [...chosen, ...rest] : [...rest, ...chosen]);
  };

  const duplicateSelected = () => {
    if (selectedIds.size === 0) return;
    const next: OrderItem[] = [];
    for (const item of history.present) {
      next.push(item);
      if (selectedIds.has(item.id)) {
        next.push({
          ...item,
          id: `page-${item.sourceIndex}-${crypto.randomUUID()}`,
        });
      }
    }
    history.set(next);
  };

  const deleteSelected = () => {
    if (selectedIds.size === 0) return;
    const next = history.present.filter((item) => !selectedIds.has(item.id));
    if (next.length === 0) {
      setFileError(
        toConversionError(new Error("Keep at least one page in the document.")),
      );
      return;
    }
    history.set(next);
    setSelectedIds(new Set());
  };

  const rotateSelected = (delta = 90) => {
    if (selectedIds.size === 0) return;
    history.set(
      history.present.map((item) =>
        selectedIds.has(item.id)
          ? { ...item, rotation: (item.rotation + delta + 360) % 360 }
          : item,
      ),
    );
  };

  const rotateItem = (id: string) => {
    history.set(
      history.present.map((item) =>
        item.id === id
          ? { ...item, rotation: (item.rotation + 90 + 360) % 360 }
          : item,
      ),
    );
  };

  const resetOrder = () => {
    if (!selected) return;
    history.reset(initialOrder(selected.pageCount));
    setSelectedIds(new Set());
  };

  const reverseOrder = () => {
    history.set([...history.present].reverse());
  };

  const exportPdf = async () => {
    if (!selected) return;
    if (history.present.length === 0) {
      setFileError(toConversionError(new Error("Keep at least one page.")));
      return;
    }
    try {
      const { toProcessingInput } = await import("@/core/pdf/selected-pdf");
      const input = await toProcessingInput(selected);
      const order: ReorderEntry[] = history.present.map((item) => ({
        sourceIndex: item.sourceIndex,
        rotation: item.rotation,
      }));
      await run("reorder", [input], { order });
    } catch (cause) {
      setFileError(toConversionError(cause));
    }
  };

  return (
    <ToolShell
      title="Reorder Pages"
      description="Reorder, duplicate, delete and rotate pages with a visual workspace, then export a rebuilt PDF."
      icon="ListChecks"
      mode="browser"
      limits={
        <>
          Up to {formatBytes(PROCESSING_LIMITS.maxFileBytes)} and{" "}
          {PROCESSING_LIMITS.maxEditorPages} output pages. The source document is
          never changed.
        </>
      }
      aside={
        <>
          <EditorStatusCard title="Output order">
            The grid order is the final PDF page order. Duplicate pages create
            independent copies. Rotation is added to each page's existing
            rotation.
          </EditorStatusCard>
          <Card>
            <h2 className="text-[14px] font-semibold text-text">Touch controls</h2>
            <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
              Drag-and-drop is available on desktop. On touch devices use the
              up/down buttons and the move-to-start/end actions; no hover or drag
              gesture is required.
            </p>
          </Card>
        </>
      }
    >
      {result ? (
        <DownloadPanel
          files={result.files}
          onReset={clearAll}
          title="Reordered PDF is ready"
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
          description="Page thumbnails are rendered locally."
        >
          <PdfDropzone
            onFiles={(files) => void addFile(files)}
            disabled={loadingFile || running}
            title="Drop a PDF to organize"
            hint="Choose a PDF from your device"
          />
          {loadingFile ? (
            <p className="mt-2 text-[12.5px] text-muted">Reading PDF…</p>
          ) : null}
        </ToolStep>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-1.5 rounded-[9px] border border-border bg-surface px-2 py-2">
            <UndoRedoButtons
              canUndo={history.canUndo}
              canRedo={history.canRedo}
              onUndo={history.undo}
              onRedo={history.redo}
            />
            <span className="mx-1 hidden h-5 w-px bg-border sm:block" />
            <button
              type="button"
              onClick={() =>
                setSelectedIds(new Set(history.present.map((item) => item.id)))
              }
              className={buttonClasses("ghost", "sm", "h-8 px-2 text-[11.5px]")}
            >
              Select all
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className={buttonClasses("ghost", "sm", "h-8 px-2 text-[11.5px]")}
            >
              Clear selection
            </button>
            <button
              type="button"
              onClick={reverseOrder}
              className={buttonClasses("ghost", "sm", "h-8 px-2 text-[11.5px]")}
            >
              Reverse
            </button>
            <button
              type="button"
              onClick={resetOrder}
              className={buttonClasses("ghost", "sm", "h-8 px-2 text-[11.5px]")}
            >
              Reset order
            </button>
            <span className="ml-auto text-[11.5px] text-faint">
              {selectedIds.size} selected · {history.present.length} output pages
            </span>
            {history.canUndo ? <Badge tone="warning">Unsaved</Badge> : null}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => moveSelected(-1)}
              disabled={selectedIds.size === 0}
              className={buttonClasses("secondary", "sm", "h-8 px-2 text-[11.5px]")}
            >
              <Icon name="ArrowUp" className="size-3.5" />
              Move up
            </button>
            <button
              type="button"
              onClick={() => moveSelected(1)}
              disabled={selectedIds.size === 0}
              className={buttonClasses("secondary", "sm", "h-8 px-2 text-[11.5px]")}
            >
              <Icon name="ArrowDown" className="size-3.5" />
              Move down
            </button>
            <button
              type="button"
              onClick={() => moveSelectedTo("start")}
              disabled={selectedIds.size === 0}
              className={buttonClasses("ghost", "sm", "h-8 px-2 text-[11.5px]")}
            >
              To start
            </button>
            <button
              type="button"
              onClick={() => moveSelectedTo("end")}
              disabled={selectedIds.size === 0}
              className={buttonClasses("ghost", "sm", "h-8 px-2 text-[11.5px]")}
            >
              To end
            </button>
            <button
              type="button"
              onClick={() => rotateSelected(90)}
              disabled={selectedIds.size === 0}
              className={buttonClasses("secondary", "sm", "h-8 px-2 text-[11.5px]")}
            >
              <Icon name="RotateCw" className="size-3.5" />
              Rotate 90°
            </button>
            <button
              type="button"
              onClick={duplicateSelected}
              disabled={selectedIds.size === 0}
              className={buttonClasses("secondary", "sm", "h-8 px-2 text-[11.5px]")}
            >
              <Icon name="Copy" className="size-3.5" />
              Duplicate
            </button>
            <button
              type="button"
              onClick={deleteSelected}
              disabled={selectedIds.size === 0}
              className={buttonClasses("ghost", "sm", "h-8 px-2 text-[11.5px] text-danger")}
            >
              <Icon name="X" className="size-3.5" />
              Delete
            </button>
          </div>

          <Card>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
              {history.present.map((item, index) => {
                const active = selectedIds.has(item.id);
                const thumb = thumbnailMap.get(item.sourceIndex);
                return (
                  <div
                    key={item.id}
                    draggable
                    data-testid="reorder-page-card"
                    onDragStart={(event) => {
                      setDragIndex(index);
                      event.dataTransfer.effectAllowed = "move";
                      event.dataTransfer.setData("text/plain", String(index));
                    }}
                    onDragEnd={() => setDragIndex(null)}
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={(event) => {
                      event.preventDefault();
                      const raw = event.dataTransfer.getData("text/plain");
                      const from = raw === "" ? dragIndex : Number(raw);
                      if (typeof from === "number" && Number.isInteger(from)) {
                        const next = [...history.present];
                        const [moved] = next.splice(from, 1);
                        next.splice(index, 0, moved);
                        history.set(next);
                      }
                      setDragIndex(null);
                    }}
                    onClick={() => toggleSelected(item.id)}
                    className={`cursor-grab rounded-[8px] border bg-surface p-1.5 transition-colors ${
                      active
                        ? "border-accent bg-accent-soft/40"
                        : "border-border hover:border-border-strong"
                    }`}
                  >
                    <div className="relative aspect-[3/4] overflow-hidden rounded-[5px] border border-border bg-white">
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={`Output page ${index + 1}, source page ${item.sourceIndex + 1}`}
                          className="h-full w-full object-contain"
                          style={{
                            transform: `rotate(${item.rotation}deg)`,
                          }}
                          loading="lazy"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center text-[11px] text-faint">
                          Page {item.sourceIndex + 1}
                        </div>
                      )}
                      <span className="absolute left-1 top-1 rounded bg-black/75 px-1.5 py-0.5 text-[10.5px] font-medium text-white">
                        {index + 1}
                      </span>
                      {active ? (
                        <span className="absolute right-1 top-1 rounded bg-accent px-1 py-0.5 text-[10px] font-medium text-white">
                          selected
                        </span>
                      ) : null}
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          rotateItem(item.id);
                        }}
                        className="absolute bottom-1 right-1 inline-flex size-6 items-center justify-center rounded bg-black/70 text-white"
                        aria-label={`Rotate output page ${index + 1} 90 degrees`}
                        title="Rotate 90°"
                      >
                        <Icon name="RotateCw" className="size-3" />
                      </button>
                    </div>
                    <p className="mt-1 truncate text-[10.5px] text-faint">
                      Source {item.sourceIndex + 1}
                      {item.rotation ? ` · +${item.rotation}°` : ""}
                    </p>
                  </div>
                );
              })}
            </div>
            <div className="mt-3">
              <ConversionNote>
                Desktop: drag thumbnails to reorder. Mobile: select pages and use
                Move up/down, To start/end, Rotate, Duplicate or Delete. Thumbnails
                beyond the first 80 pages are represented by numbered placeholders.
              </ConversionNote>
            </div>
          </Card>

          <ConversionPrivacyDisclosure mode="browser" />

          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[14px] font-medium text-text">
                  Export the reordered PDF
                </p>
                <p className="mt-0.5 text-[12.5px] text-muted">
                  Page count and order are validated after generation.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void exportPdf()}
                disabled={running || history.present.length === 0}
                className={buttonClasses("primary", "md")}
              >
                <Icon name="Download" className="size-4" />
                Export reordered PDF
              </button>
            </div>
          </Card>
        </>
      )}
    </ToolShell>
  );
}
