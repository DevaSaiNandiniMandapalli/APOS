import { useEffect, useMemo, useState, type PointerEvent } from "react";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { Badge } from "@/components/ui/Badge";
import { buttonClasses } from "@/components/ui/Button";
import { ToolShell, ToolStep } from "@/components/processing/ToolShell";
import { PdfDropzone } from "@/components/files/PdfDropzone";
import { PdfThumbnailGrid } from "@/components/pdf-preview/PdfThumbnailGrid";
import { DownloadPanel } from "@/components/downloads/DownloadPanel";
import { ProcessingProgressPanel } from "@/components/processing/ProcessingProgressPanel";
import { ToolErrorPanel } from "@/components/processing/ToolErrorPanel";
import { ConversionErrorPanel } from "@/components/conversion/ConversionError";
import { ConversionPrivacyDisclosure } from "@/components/conversion/ConversionPrivacyDisclosure";
import {
  EditorStatusCard,
  PageNavigation,
  PdfEditorToolbar,
  UndoRedoButtons,
  ZoomControls,
} from "@/components/pdf-editor/PdfEditorChrome";
import { PdfDocumentViewer } from "@/components/pdf-editor/PdfDocumentViewer";
import type { PdfViewMetrics } from "@/components/pdf-editor/PdfDocumentViewer";
import { usePdfJob } from "@/core/engine/usePdfJob";
import { toConversionError } from "@/core/conversion/conversion-errors";
import { useEditorHistory, useUnsavedChangesWarning } from "@/core/editor/useEditorHistory";
import { PROCESSING_LIMITS, formatBytes } from "@/core/engine/processing-limits";
import { inspectSelectedPdf, type SelectedPdf } from "@/core/pdf/selected-pdf";
import type {
  EditorAlignment,
  EditorFontId,
  TextOverlay,
} from "@/core/pdf/pdf-editor-types";

const FONT_STACKS: Record<EditorFontId, string> = {
  helvetica: "Helvetica, Arial, sans-serif",
  times: '"Times New Roman", Times, serif',
  courier: '"Courier New", Courier, monospace',
};

function pageDisplaySize(selected: SelectedPdf, pageIndex: number) {
  const page = selected.inspection.pages[pageIndex];
  const rotated = page.rotation % 180 !== 0;
  return {
    width: rotated ? page.height : page.width,
    height: rotated ? page.width : page.height,
  };
}

function newOverlay(pageIndex: number, selected: SelectedPdf): TextOverlay {
  const size = pageDisplaySize(selected, pageIndex);
  const width = Math.min(180, Math.max(60, size.width * 0.4));
  const height = 32;
  return {
    id: crypto.randomUUID(),
    pageIndex,
    x: Math.max(12, (size.width - width) / 2),
    y: Math.max(12, size.height / 2 - height / 2),
    width,
    height,
    text: "New text",
    font: "helvetica",
    fontSize: 14,
    color: "#111111",
    opacity: 1,
    rotation: 0,
    align: "left",
    bold: false,
    italic: false,
    lineHeight: 1.25,
  };
}

export function EditPdfTextTool() {
  const [selected, setSelected] = useState<SelectedPdf | null>(null);
  const [loadingFile, setLoadingFile] = useState(false);
  const [fileError, setFileError] = useState<ReturnType<typeof toConversionError> | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [pageCount, setPageCount] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [fitWidth, setFitWidth] = useState(true);
  const [metrics, setMetrics] = useState<PdfViewMetrics | null>(null);
  const [selectedOverlayId, setSelectedOverlayId] = useState<string | null>(null);
  const history = useEditorHistory<TextOverlay[]>([]);
  useUnsavedChangesWarning(history.present.length > 0);
  const { run, cancel, reset, running, progress, error, result } = usePdfJob();
  const [drag, setDrag] = useState<{
    id: string;
    mode: "move" | "resize";
    startX: number;
    startY: number;
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);

  const pageIndex = pageNumber - 1;
  const overlays = useMemo(
    () => history.present.filter((overlay) => overlay.pageIndex === pageIndex),
    [history.present, pageIndex],
  );
  const selectedOverlay =
    overlays.find((overlay) => overlay.id === selectedOverlayId) ?? null;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && /INPUT|TEXTAREA|SELECT/.test(target.tagName)) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) history.redo();
        else history.undo();
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "y") {
        event.preventDefault();
        history.redo();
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
    history.reset([]);
    setSelectedOverlayId(null);
    try {
      const inspected = await inspectSelectedPdf(file);
      setSelected(inspected);
      setPageCount(inspected.pageCount);
      setPageNumber(1);
      setZoom(1);
      setFitWidth(true);
    } catch (cause) {
      setSelected(null);
      setFileError(toConversionError(cause));
    } finally {
      setLoadingFile(false);
    }
  };

  const clearAll = () => {
    if (!result && history.present.length > 0) {
      const accepted = window.confirm(
        "Discard the current text overlays and choose another PDF?",
      );
      if (!accepted) return;
    }
    reset();
    history.reset([]);
    setSelected(null);
    setSelectedOverlayId(null);
    setPageCount(0);
    setPageNumber(1);
    setFileError(null);
  };

  const addOverlay = () => {
    if (!selected) return;
    const overlay = newOverlay(pageIndex, selected);
    history.set([...history.present, overlay]);
    setSelectedOverlayId(overlay.id);
  };

  const updateOverlay = (id: string, patch: Partial<TextOverlay>, record = true) => {
    history.set(
      history.present.map((overlay) =>
        overlay.id === id ? { ...overlay, ...patch } : overlay,
      ),
      record,
    );
  };

  const deleteOverlay = (id: string) => {
    history.set(history.present.filter((overlay) => overlay.id !== id));
    if (selectedOverlayId === id) setSelectedOverlayId(null);
  };

  const beginDrag = (
    event: PointerEvent<HTMLElement>,
    overlay: TextOverlay,
    mode: "move" | "resize",
  ) => {
    if (!metrics) return;
    event.preventDefault();
    event.stopPropagation();
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    history.pushHistory();
    setSelectedOverlayId(overlay.id);
    setDrag({
      id: overlay.id,
      mode,
      startX: event.clientX,
      startY: event.clientY,
      x: overlay.x,
      y: overlay.y,
      width: overlay.width,
      height: overlay.height,
    });
  };

  const moveDrag = (event: PointerEvent<HTMLElement>) => {
    if (!drag || !metrics || !selected) return;
    const deltaX = (event.clientX - drag.startX) / metrics.scale;
    const deltaY = (event.clientY - drag.startY) / metrics.scale;
    const page = pageDisplaySize(selected, pageIndex);
    const overlay = history.present.find((item) => item.id === drag.id);
    if (!overlay) return;
    if (drag.mode === "move") {
      const x = Math.max(0, Math.min(page.width - overlay.width, drag.x + deltaX));
      const y = Math.max(0, Math.min(page.height - overlay.height, drag.y + deltaY));
      updateOverlay(drag.id, { x, y }, false);
    } else {
      const width = Math.max(40, Math.min(page.width - overlay.x, drag.width + deltaX));
      const height = Math.max(20, Math.min(page.height - overlay.y, drag.height + deltaY));
      updateOverlay(drag.id, { width, height }, false);
    }
  };

  const endDrag = (event: PointerEvent<HTMLElement>) => {
    if (drag) {
      (event.currentTarget as HTMLElement).releasePointerCapture(event.pointerId);
    }
    setDrag(null);
  };

  const exportPdf = async () => {
    if (!selected || history.present.length === 0) return;
    try {
      const { toProcessingInput } = await import("@/core/pdf/selected-pdf");
      const input = await toProcessingInput(selected);
      await run("text-overlay", [input], { overlays: history.present });
    } catch (cause) {
      setFileError(toConversionError(cause));
    }
  };

  return (
    <ToolShell
      title="Edit PDF Text"
      description="Add editable text overlays to a PDF, move and style them, then export a new PDF. Existing embedded text is preserved but is not replaced."
      icon="PenLine"
      mode="browser"
      limits={
        <>
          Up to {formatBytes(PROCESSING_LIMITS.maxFileBytes)} and{" "}
          {PROCESSING_LIMITS.maxEditorPages} pages. Overlay editing uses PDF
          standard fonts; original PDF text replacement is not offered.
        </>
      }
      aside={
        <>
          <EditorStatusCard title="Honest capability statement" tone="warning">
            This is <strong className="text-text">overlay editing</strong>. APOS
            adds new text objects on top of the existing page. It does not remove
            or reflow the PDF's original embedded text. Use the original file for
            content that must remain unchanged underneath.
          </EditorStatusCard>
          <Card>
            <h2 className="text-[13px] font-semibold text-text">Shortcuts</h2>
            <ul className="mt-1.5 space-y-1 text-[11px] text-muted">
              <li>Ctrl/Cmd + Z — undo</li>
              <li>Ctrl/Cmd + Y — redo</li>
              <li>Drag a text box to move it</li>
              <li>Drag the corner handle to resize</li>
            </ul>
          </Card>
        </>
      }
    >
      {result ? (
        <DownloadPanel
          files={result.files}
          onReset={clearAll}
          title="Edited PDF is ready"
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
          description="The document is inspected and rendered locally. No upload occurs."
        >
          <PdfDropzone
            onFiles={(files) => void addFile(files)}
            disabled={loadingFile || running}
            title="Drop a PDF to edit"
            hint="Choose a PDF from your device"
          />
          {loadingFile ? (
            <p className="mt-2 text-[11.5px] text-muted">Reading PDF…</p>
          ) : null}
        </ToolStep>
      ) : (
        <>
          <PdfEditorToolbar>
            <UndoRedoButtons
              canUndo={history.canUndo}
              canRedo={history.canRedo}
              onUndo={history.undo}
              onRedo={history.redo}
            />
            <span className="mx-1 hidden h-5 w-px bg-border sm:block" />
            <PageNavigation
              pageNumber={pageNumber}
              pageCount={pageCount || selected.pageCount}
              onChange={setPageNumber}
            />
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
            <span className="mx-1 hidden h-5 w-px bg-border sm:block" />
            <button
              type="button"
              onClick={addOverlay}
              disabled={running}
              className={buttonClasses("primary", "sm", "h-8")}
            >
              <Icon name="Plus" className="size-3.5" />
              Add text
            </button>
            <button
              type="button"
              onClick={clearAll}
              disabled={running}
              className={buttonClasses("ghost", "sm", "h-8 px-2 text-[11px]")}
            >
              Replace file
            </button>
            {!result && history.present.length > 0 ? (
              <Badge tone="warning">Unsaved changes</Badge>
            ) : null}
          </PdfEditorToolbar>

          <div className="grid grid-cols-1 gap-3 xl:grid-cols-[230px_minmax(0,1fr)_290px]">
            <Card className="order-2 xl:order-1">
              <h2 className="text-[13px] font-semibold text-text">Pages</h2>
              <p className="mt-0.5 text-[10.5px] text-faint">
                Click a page to edit it.
              </p>
              <div className="mt-2">
                <PdfThumbnailGrid
                  file={selected.file}
                  maxPages={80}
                  selected={new Set([pageNumber])}
                  onToggle={(page) => setPageNumber(page)}
                  label=""
                  compact
                />
              </div>
            </Card>

            <div className="order-1 min-w-0 xl:order-2">
              <PdfDocumentViewer
                file={selected.file}
                pageNumber={pageNumber}
                zoom={zoom}
                fitWidth={fitWidth}
                onPageCount={setPageCount}
                onMetrics={setMetrics}
                renderOverlay={(view) => (
                  <>
                    {overlays.map((overlay) => {
                      const active = overlay.id === selectedOverlayId;
                      return (
                        <div
                          key={overlay.id}
                          role="button"
                          tabIndex={0}
                          aria-label={`Text overlay: ${overlay.text.slice(0, 40)}`}
                          onPointerDown={(event) => beginDrag(event, overlay, "move")}
                          onPointerMove={moveDrag}
                          onPointerUp={endDrag}
                          onKeyDown={(event) => {
                            if (event.key === "Enter") setSelectedOverlayId(overlay.id);
                            if (event.key === "Delete" || event.key === "Backspace") {
                              deleteOverlay(overlay.id);
                            }
                          }}
                          className="absolute cursor-move select-none"
                          style={{
                            left: overlay.x * view.scale,
                            top: overlay.y * view.scale,
                            width: overlay.width * view.scale,
                            minHeight: overlay.height * view.scale,
                            color: overlay.color,
                            opacity: overlay.opacity,
                            transform: `rotate(${overlay.rotation}deg)`,
                            transformOrigin: "center",
                            fontFamily: FONT_STACKS[overlay.font],
                            fontSize: overlay.fontSize * view.scale,
                            fontWeight: overlay.bold ? 700 : 400,
                            fontStyle: overlay.italic ? "italic" : "normal",
                            textAlign: overlay.align,
                            lineHeight: overlay.lineHeight,
                            whiteSpace: "pre-wrap",
                            overflow: "hidden",
                            outline: active ? "2px solid #B42318" : "1px dashed rgba(180,35,24,0.35)",
                            outlineOffset: 2,
                            touchAction: "none",
                          }}
                        >
                          {overlay.text || " "}
                          {active ? (
                            <span
                              role="presentation"
                              aria-label="Resize text overlay"
                              onPointerDown={(event) =>
                                beginDrag(event, overlay, "resize")
                              }
                              onPointerMove={moveDrag}
                              onPointerUp={endDrag}
                              className="absolute -bottom-1 -right-1 size-3 cursor-nwse-resize rounded-sm border border-white bg-accent"
                              style={{ touchAction: "none" }}
                            />
                          ) : null}
                        </div>
                      );
                    })}
                  </>
                )}
              />
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
                <span>
                  Page {pageNumber} of {pageCount || selected.pageCount} ·{" "}
                  {overlays.length} overlay{overlays.length === 1 ? "" : "s"} on this
                  page
                </span>
                <span>{history.present.length} total overlay(s)</span>
              </div>
            </div>

            <Card className="order-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[13px] font-semibold text-text">
                  Text properties
                </h2>
                {selectedOverlay ? (
                  <button
                    type="button"
                    onClick={() => deleteOverlay(selectedOverlay.id)}
                    className={buttonClasses("ghost", "sm", "h-7 px-2 text-[10.5px] text-danger")}
                  >
                    Delete
                  </button>
                ) : null}
              </div>
              {selectedOverlay ? (
                <div className="mt-2 space-y-2.5">
                  <label className="block">
                    <span className="text-[10.5px] font-medium text-faint">Text</span>
                    <textarea
                      value={selectedOverlay.text}
                      onChange={(event) =>
                        updateOverlay(selectedOverlay.id, { text: event.target.value })
                      }
                      rows={3}
                      aria-label="Overlay text"
                      className="mt-0.5 w-full resize-y rounded-[6px] border border-border bg-surface px-2 py-1.5 text-[11.5px] text-text outline-none focus:border-accent/50"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="text-[10.5px] font-medium text-faint">Font</span>
                      <select
                        value={selectedOverlay.font}
                        onChange={(event) =>
                          updateOverlay(selectedOverlay.id, {
                            font: event.target.value as EditorFontId,
                          })
                        }
                        className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface px-1.5 text-[11px] text-text outline-none focus:border-accent/50"
                      >
                        <option value="helvetica">Helvetica</option>
                        <option value="times">Times</option>
                        <option value="courier">Courier</option>
                      </select>
                    </label>
                    <label className="block">
                      <span className="text-[10.5px] font-medium text-faint">
                        Size ({selectedOverlay.fontSize}pt)
                      </span>
                      <input
                        type="number"
                        min={6}
                        max={144}
                        value={selectedOverlay.fontSize}
                        onChange={(event) =>
                          updateOverlay(selectedOverlay.id, {
                            fontSize: Math.max(6, Number(event.target.value) || 6),
                          })
                        }
                        className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface px-1.5 text-[11px] text-text outline-none focus:border-accent/50"
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="text-[10.5px] font-medium text-faint">Color</span>
                      <input
                        type="color"
                        value={selectedOverlay.color}
                        onChange={(event) =>
                          updateOverlay(selectedOverlay.id, { color: event.target.value })
                        }
                        className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface p-1"
                        aria-label="Text colour"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[10.5px] font-medium text-faint">
                        Opacity {Math.round(selectedOverlay.opacity * 100)}%
                      </span>
                      <input
                        type="range"
                        min={0.05}
                        max={1}
                        step={0.05}
                        value={selectedOverlay.opacity}
                        onChange={(event) =>
                          updateOverlay(selectedOverlay.id, {
                            opacity: Number(event.target.value),
                          })
                        }
                        className="mt-2 w-full accent-[var(--color-accent)]"
                      />
                    </label>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        updateOverlay(selectedOverlay.id, {
                          bold: !selectedOverlay.bold,
                        })
                      }
                      aria-pressed={selectedOverlay.bold}
                      className={buttonClasses(
                        selectedOverlay.bold ? "secondary" : "ghost",
                        "sm",
                        "h-7 px-2 text-[11px] font-bold",
                      )}
                    >
                      B
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateOverlay(selectedOverlay.id, {
                          italic: !selectedOverlay.italic,
                        })
                      }
                      aria-pressed={selectedOverlay.italic}
                      className={buttonClasses(
                        selectedOverlay.italic ? "secondary" : "ghost",
                        "sm",
                        "h-7 px-2 text-[11px] italic",
                      )}
                    >
                      I
                    </button>
                    {(["left", "center", "right"] as EditorAlignment[]).map((align) => (
                      <button
                        key={align}
                        type="button"
                        onClick={() => updateOverlay(selectedOverlay.id, { align })}
                        aria-pressed={selectedOverlay.align === align}
                        className={buttonClasses(
                          selectedOverlay.align === align ? "secondary" : "ghost",
                          "sm",
                          "h-7 px-2 text-[10.5px] capitalize",
                        )}
                      >
                        {align}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="text-[10.5px] font-medium text-faint">Rotation</span>
                      <select
                        value={selectedOverlay.rotation}
                        onChange={(event) =>
                          updateOverlay(selectedOverlay.id, {
                            rotation: Number(event.target.value),
                          })
                        }
                        className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface px-1.5 text-[11px] text-text outline-none focus:border-accent/50"
                      >
                        <option value={0}>0°</option>
                        <option value={90}>90°</option>
                        <option value={180}>180°</option>
                        <option value={270}>270°</option>
                      </select>
                    </label>
                    <label className="block">
                      <span className="text-[10.5px] font-medium text-faint">
                        Line spacing
                      </span>
                      <input
                        type="number"
                        min={0.8}
                        max={3}
                        step={0.1}
                        value={selectedOverlay.lineHeight}
                        onChange={(event) =>
                          updateOverlay(selectedOverlay.id, {
                            lineHeight: Math.max(0.8, Number(event.target.value) || 1.2),
                          })
                        }
                        className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface px-1.5 text-[11px] text-text outline-none focus:border-accent/50"
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="text-[10.5px] font-medium text-faint">Width (pt)</span>
                      <input
                        type="number"
                        min={20}
                        value={Math.round(selectedOverlay.width)}
                        onChange={(event) =>
                          updateOverlay(selectedOverlay.id, {
                            width: Math.max(20, Number(event.target.value) || 20),
                          })
                        }
                        className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface px-1.5 text-[11px] text-text outline-none focus:border-accent/50"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[10.5px] font-medium text-faint">Height (pt)</span>
                      <input
                        type="number"
                        min={16}
                        value={Math.round(selectedOverlay.height)}
                        onChange={(event) =>
                          updateOverlay(selectedOverlay.id, {
                            height: Math.max(16, Number(event.target.value) || 16),
                          })
                        }
                        className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface px-1.5 text-[11px] text-text outline-none focus:border-accent/50"
                      />
                    </label>
                  </div>
                </div>
              ) : (
                <p className="mt-2 rounded-[7px] border border-dashed border-border px-2.5 py-4 text-center text-[11px] text-faint">
                  Add text or select an overlay to edit its properties.
                </p>
              )}
            </Card>
          </div>

          <ConversionPrivacyDisclosure mode="browser">
            <p className="mt-1.5 text-[10.5px] text-faint">
              Standard PDF fonts support Latin/WinAnsi text. Unsupported characters
              produce a clear export error rather than silent corruption.
            </p>
          </ConversionPrivacyDisclosure>

          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[13px] font-medium text-text">
                  Export the edited PDF
                </p>
                <p className="mt-0.5 text-[11.5px] text-muted">
                  The original file is never overwritten. Export writes a new PDF.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void exportPdf()}
                disabled={running || history.present.length === 0}
                className={buttonClasses("primary", "md")}
              >
                <Icon name="Download" className="size-4" />
                Export edited PDF
              </button>
            </div>
          </Card>
        </>
      )}
    </ToolShell>
  );
}
