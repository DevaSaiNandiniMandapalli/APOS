import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent,
} from "react";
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
import {
  extractPageTextLines,
  overlayFromLine,
  type PdfTextLine,
  type TextLayerResult,
} from "@/core/pdf/pdf-text-layer";
import { sampleTextColors } from "@/core/pdf/pdf-color-sample";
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

/** Upper bound of clickable text regions rendered per page (performance). */
const MAX_LINE_HITBOXES = 800;

function pageDisplaySize(selected: SelectedPdf, pageIndex: number) {
  const page = selected.inspection.pages[pageIndex];
  const rotated = page.rotation % 180 !== 0;
  return {
    width: rotated ? page.height : page.width,
    height: rotated ? page.width : page.height,
  };
}

function newOverlayAt(
  pageIndex: number,
  x: number,
  y: number,
): TextOverlay {
  return {
    id: crypto.randomUUID(),
    pageIndex,
    x,
    y,
    width: 160,
    height: 20,
    text: "",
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

/**
 * Approximate the caret index for a click at `offsetX` (CSS px from the text
 * origin) using canvas text measurement with the editor's standard fonts.
 */
function caretIndexAtOffset(
  text: string,
  fontPx: number,
  fontStack: string,
  offsetX: number,
): number {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) return text.length;
  context.font = `${fontPx}px ${fontStack}`;
  for (let index = 1; index <= text.length; index += 1) {
    if (context.measureText(text.slice(0, index)).width >= offsetX) {
      return index - 1;
    }
  }
  return text.length;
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
  const [canvasEl, setCanvasEl] = useState<HTMLCanvasElement | null>(null);
  const [selectedOverlayId, setSelectedOverlayId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [textLines, setTextLines] = useState<PdfTextLine[]>([]);
  const [rotatedSkipped, setRotatedSkipped] = useState(0);
  const [linesLoading, setLinesLoading] = useState(false);
  const [layerError, setLayerError] = useState<string | null>(null);
  const history = useEditorHistory<TextOverlay[]>([]);
  useUnsavedChangesWarning(history.present.length > 0);
  const { run, cancel, reset, running, progress, error, result } = usePdfJob();
  const lineCache = useRef(new Map<number, TextLayerResult>());
  const editAreaRef = useRef<HTMLTextAreaElement | null>(null);
  const pendingCaret = useRef<number | null>(null);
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
  const editedLineIds = useMemo(
    () =>
      new Set(
        overlays
          .map((overlay) => overlay.lineId)
          .filter((id): id is string => Boolean(id)),
      ),
    [overlays],
  );

  // Extract the clickable text layer for the current page.
  useEffect(() => {
    if (!selected) {
      setTextLines([]);
      setRotatedSkipped(0);
      return;
    }
    const cached = lineCache.current.get(pageIndex);
    if (cached) {
      setTextLines(cached.lines);
      setRotatedSkipped(cached.skippedRotated);
      return;
    }
    let cancelled = false;
    setLinesLoading(true);
    setLayerError(null);
    const load = async () => {
      try {
        const buffer = await selected.file.arrayBuffer();
        const extracted = await extractPageTextLines(
          new Uint8Array(buffer),
          pageIndex,
        );
        if (cancelled) return;
        lineCache.current.set(pageIndex, extracted);
        setTextLines(extracted.lines);
        setRotatedSkipped(extracted.skippedRotated);
      } catch {
        if (!cancelled) setLayerError("The text layer for this page could not be read.");
      } finally {
        if (!cancelled) setLinesLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [selected, pageIndex]);

  // Place the caret (when a line was clicked) and focus the active editor.
  useEffect(() => {
    if (!editingId) return;
    const area = editAreaRef.current;
    if (!area) return;
    area.focus();
    const caret = pendingCaret.current;
    pendingCaret.current = null;
    if (caret === null) {
      area.setSelectionRange(area.value.length, area.value.length);
    } else {
      area.setSelectionRange(caret, caret);
    }
    area.style.height = `${area.scrollHeight}px`;
  }, [editingId]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && /INPUT|TEXTAREA|SELECT/.test(target.tagName)) {
        if (event.key === "Escape") setEditingId(null);
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) history.redo();
        else history.undo();
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "y") {
        event.preventDefault();
        history.redo();
      } else if (event.key === "Escape") {
        setEditingId(null);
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
    setEditingId(null);
    lineCache.current.clear();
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
        "Discard the current text edits and choose another PDF?",
      );
      if (!accepted) return;
    }
    reset();
    history.reset([]);
    setSelected(null);
    setSelectedOverlayId(null);
    setEditingId(null);
    lineCache.current.clear();
    setPageCount(0);
    setPageNumber(1);
    setFileError(null);
  };

  const updateOverlay = (id: string, patch: Partial<TextOverlay>, record = true) => {
    history.update(
      (prev) => prev.map((overlay) => (overlay.id === id ? { ...overlay, ...patch } : overlay)),
      record,
    );
  };

  const deleteOverlay = (id: string) => {
    history.update((prev) => prev.filter((overlay) => overlay.id !== id));
    if (selectedOverlayId === id) setSelectedOverlayId(null);
    if (editingId === id) setEditingId(null);
  };

  /** Click on existing text: open an in-place editor over that line. */
  const editLine = (line: PdfTextLine, clickOffsetX: number) => {
    if (!selected || !metrics) return;
    const colors = sampleTextColors(canvasEl, {
      x: line.x * metrics.scale,
      y: line.y * metrics.scale,
      width: line.width * metrics.scale,
      height: line.height * metrics.scale,
    });
    const overlay = overlayFromLine(line, pageIndex, {
      text: colors.text,
      cover: colors.background,
    });
    history.pushHistory();
    history.update((prev) => [...prev, overlay]);
    setSelectedOverlayId(overlay.id);
    pendingCaret.current = caretIndexAtOffset(
      line.text,
      line.fontSize * metrics.scale,
      FONT_STACKS[overlay.font],
      clickOffsetX,
    );
    setEditingId(overlay.id);
  };

  /** Click on empty page space: start a new text box right there. */
  const addTextAt = (displayX: number, displayY: number) => {
    const overlay = newOverlayAt(pageIndex, displayX, displayY - 7);
    history.pushHistory();
    history.update((prev) => [...prev, overlay]);
    setSelectedOverlayId(overlay.id);
    pendingCaret.current = null;
    setEditingId(overlay.id);
  };

  /**
   * Click on the overlay container's empty area: exit editing, or start a new
   * text box at the click point. Clicks on text regions and boxes stop
   * propagation before reaching this handler.
   */
  const onBackgroundClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (!selected || !metrics) return;
    if (event.target !== event.currentTarget) return;
    if (editingId) {
      setEditingId(null);
      return;
    }
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / metrics.scale;
    const y = (event.clientY - bounds.top) / metrics.scale;
    addTextAt(x, y);
  };

  const addOverlay = () => {
    if (!selected) return;
    const size = pageDisplaySize(selected, pageIndex);
    addTextAt(Math.max(12, (size.width - 160) / 2), Math.max(12, size.height / 2));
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
    setEditingId(null);
    // Empty boxes without a cover would fail export; drop them silently.
    const exportable = history.present.filter(
      (overlay) => overlay.text.trim().length > 0 || overlay.cover,
    );
    if (exportable.length === 0) return;
    try {
      const { toProcessingInput } = await import("@/core/pdf/selected-pdf");
      const input = await toProcessingInput(selected);
      await run("text-overlay", [input], { overlays: exportable });
    } catch (cause) {
      setFileError(toConversionError(cause));
    }
  };

  const renderHitboxes = (scale: number) =>
    textLines.slice(0, MAX_LINE_HITBOXES).map((line) => {
      if (editedLineIds.has(line.id)) return null;
      return (
        <div
          key={line.id}
          role="button"
          tabIndex={-1}
          aria-label={`Edit text: ${line.text.slice(0, 60)}`}
          title={line.text}
          onClick={(event) => {
            event.stopPropagation();
            const bounds = event.currentTarget.getBoundingClientRect();
            editLine(line, event.clientX - bounds.left);
          }}
          className="absolute cursor-text rounded-[2px] hover:bg-[rgba(59,130,246,0.14)] hover:outline hover:outline-1 hover:outline-[rgba(59,130,246,0.5)]"
          style={{
            left: line.x * scale,
            top: line.y * scale,
            width: Math.max(4, line.width * scale),
            height: line.height * scale,
          }}
        />
      );
    });

  const renderOverlays = (view: PdfViewMetrics) => (
    <div
      className="absolute inset-0"
      onClick={onBackgroundClick}
    >
      {renderHitboxes(view.scale)}
      {overlays.map((overlay) => {
        const active = overlay.id === selectedOverlayId;
        const editing = overlay.id === editingId;
        const boxStyle: CSSProperties = {
          left: overlay.x * view.scale,
          top: overlay.y * view.scale,
          width: overlay.width * view.scale,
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
        };
        if (editing) {
          const growToFit = (text: string) => {
            if (!metrics) return null;
            const measure = document.createElement("canvas").getContext("2d");
            if (!measure) return null;
            measure.font = `${overlay.fontSize * metrics.scale}px ${FONT_STACKS[overlay.font]}`;
            const longest = Math.max(
              ...text.split("\n").map((line) => measure.measureText(line).width),
              0,
            );
            const needed = longest / metrics.scale + overlay.fontSize * 0.4;
            return needed > overlay.width ? Math.ceil(needed) : null;
          };
          return (
            <textarea
              key={overlay.id}
              ref={editAreaRef}
              // Uncontrolled while editing: the DOM holds the truth during
              // typing, so rapid keystrokes can never be clobbered by React
              // re-renders. State is mirrored for export and properties.
              defaultValue={overlay.text}
              onChange={(event) => {
                const value = event.target.value;
                updateOverlay(overlay.id, { text: value }, false);
                const width = growToFit(value);
                if (width !== null) updateOverlay(overlay.id, { width }, false);
                event.target.style.height = "auto";
                event.target.style.height = `${event.target.scrollHeight}px`;
              }}
              onBlur={(event) => {
                updateOverlay(overlay.id, { text: event.target.value }, false);
                // A brand-new box left empty is discarded instead of becoming
                // an unexportable "overlay has no text" error.
                if (!event.target.value.trim() && !overlay.cover) {
                  deleteOverlay(overlay.id);
                }
                setEditingId(null);
              }}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.preventDefault();
                  // Escape unmounts the editor without a blur event, so the
                  // empty-box discard must happen here too.
                  if (!event.currentTarget.value.trim() && !overlay.cover) {
                    deleteOverlay(overlay.id);
                  }
                  setEditingId(null);
                }
                event.stopPropagation();
              }}
              aria-label="Edit text in place"
              className="absolute resize-none overflow-hidden rounded-[2px] border border-accent p-0 outline-none"
              style={{
                ...boxStyle,
                minHeight: overlay.height * view.scale,
                height: overlay.height * view.scale,
                background: overlay.cover ?? "rgba(255,255,255,0.85)",
                whiteSpace: "pre-wrap",
                touchAction: "none",
              }}
              rows={1}
            />
          );
        }
        return (
          <div
            key={overlay.id}
            role="button"
            tabIndex={0}
            aria-label={`Text: ${overlay.text.slice(0, 40) || "empty"}`}
            onPointerDown={(event) => beginDrag(event, overlay, "move")}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
            onDoubleClick={(event) => {
              event.stopPropagation();
              pendingCaret.current = null;
              setEditingId(overlay.id);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                pendingCaret.current = null;
                setEditingId(overlay.id);
              }
              if (event.key === "Delete" || event.key === "Backspace") {
                deleteOverlay(overlay.id);
              }
            }}
            className="absolute cursor-move select-none"
            style={{
              ...boxStyle,
              minHeight: overlay.height * view.scale,
              background: overlay.cover,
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
                onPointerDown={(event) => beginDrag(event, overlay, "resize")}
                onPointerMove={moveDrag}
                onPointerUp={endDrag}
                className="absolute -bottom-1 -right-1 size-3 cursor-nwse-resize rounded-sm border border-white bg-accent"
                style={{ touchAction: "none" }}
              />
            ) : null}
          </div>
        );
      })}
    </div>
  );

  return (
    <ToolShell
      title="Edit PDF Text"
      description="Click any text on the page to edit it in place — add, change or remove it — or click empty space to add new text. Export writes a new PDF."
      icon="PenLine"
      mode="browser"
      limits={
        <>
          Up to {formatBytes(PROCESSING_LIMITS.maxFileBytes)} and{" "}
          {PROCESSING_LIMITS.maxEditorPages} pages. In-place edits replace text
          visually using PDF standard fonts (Latin text); scanned pages without
          a text layer can only receive new text.
        </>
      }
      aside={
        <>
          <EditorStatusCard title="How in-place editing works" tone="warning">
            Clicking text opens an editor over it. On export APOS covers the
            original glyphs with a background-matched rectangle and draws your
            edited text on top — a <strong className="text-text">visual
            replacement</strong>, not a rewrite of the PDF's text objects.
            Removing text leaves the underlying glyphs hidden under the cover.
            Check the preview against patterned or image backgrounds.
          </EditorStatusCard>
          <Card>
            <h2 className="text-[14px] font-semibold text-text">Shortcuts</h2>
            <ul className="mt-1.5 space-y-1 text-[12px] text-muted">
              <li>Click text — place the cursor and edit</li>
              <li>Click empty space — add a new text box</li>
              <li>Ctrl/Cmd + Z — undo</li>
              <li>Ctrl/Cmd + Y — redo</li>
              <li>Drag a text box to move it</li>
              <li>Drag the corner handle to resize</li>
              <li>Escape — stop editing</li>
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
            <p className="mt-2 text-[12.5px] text-muted">Reading PDF…</p>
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
              className={buttonClasses("ghost", "sm", "h-8 px-2 text-[12px]")}
            >
              Replace file
            </button>
            {!result && history.present.length > 0 ? (
              <Badge tone="warning">Unsaved changes</Badge>
            ) : null}
          </PdfEditorToolbar>

          <div className="grid grid-cols-1 gap-3 xl:grid-cols-[230px_minmax(0,1fr)_290px]">
            <Card className="order-2 xl:order-1">
              <h2 className="text-[14px] font-semibold text-text">Pages</h2>
              <p className="mt-0.5 text-[11.5px] text-faint">
                Click a page to edit it.
              </p>
              <div className="mt-2">
                <PdfThumbnailGrid
                  file={selected.file}
                  maxPages={80}
                  selected={new Set([pageNumber])}
                  onToggle={(page) => {
                    setEditingId(null);
                    setPageNumber(page);
                  }}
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
                onCanvas={setCanvasEl}
                renderOverlay={renderOverlays}
              />
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[12px] text-muted">
                <span>
                  {linesLoading
                    ? "Reading the page text layer…"
                    : layerError
                      ? layerError
                      : textLines.length === 0
                        ? "No editable text found on this page (it may be a scan). Click empty space to add text."
                        : `${textLines.length} text region${textLines.length === 1 ? "" : "s"} on this page — click any text to edit it, click empty space to add text.`}
                </span>
                <span>
                  {history.present.length} edit{history.present.length === 1 ? "" : "s"}
                </span>
              </div>
              {rotatedSkipped > 0 && !linesLoading ? (
                <p className="mt-1 text-[12px] text-muted">
                  {rotatedSkipped} rotated or vertical text piece
                  {rotatedSkipped === 1 ? "" : "s"} on this page cannot be edited
                  in place.
                </p>
              ) : null}
            </div>

            <Card className="order-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[14px] font-semibold text-text">
                  Text properties
                </h2>
                {selectedOverlay ? (
                  <button
                    type="button"
                    onClick={() => deleteOverlay(selectedOverlay.id)}
                    className={buttonClasses("ghost", "sm", "h-7 px-2 text-[11.5px] text-danger")}
                  >
                    {selectedOverlay.lineId ? "Restore original text" : "Delete"}
                  </button>
                ) : null}
              </div>
              {selectedOverlay ? (
                <div className="mt-2 space-y-2.5">
                  <label className="block">
                    <span className="text-[11.5px] font-medium text-faint">Text</span>
                    <textarea
                      value={selectedOverlay.text}
                      onChange={(event) =>
                        updateOverlay(selectedOverlay.id, { text: event.target.value })
                      }
                      rows={3}
                      aria-label="Overlay text"
                      className="mt-0.5 w-full resize-y rounded-[6px] border border-border bg-surface px-2 py-1.5 text-[12.5px] text-text outline-none focus:border-accent/50"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="text-[11.5px] font-medium text-faint">Font</span>
                      <select
                        value={selectedOverlay.font}
                        onChange={(event) =>
                          updateOverlay(selectedOverlay.id, {
                            font: event.target.value as EditorFontId,
                          })
                        }
                        className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface px-1.5 text-[12px] text-text outline-none focus:border-accent/50"
                      >
                        <option value="helvetica">Helvetica</option>
                        <option value="times">Times</option>
                        <option value="courier">Courier</option>
                      </select>
                    </label>
                    <label className="block">
                      <span className="text-[11.5px] font-medium text-faint">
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
                        className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface px-1.5 text-[12px] text-text outline-none focus:border-accent/50"
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="text-[11.5px] font-medium text-faint">Color</span>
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
                    {selectedOverlay.lineId ? (
                      <label className="block">
                        <span className="text-[11.5px] font-medium text-faint">
                          Cover color
                        </span>
                        <input
                          type="color"
                          value={selectedOverlay.cover ?? "#ffffff"}
                          onChange={(event) =>
                            updateOverlay(selectedOverlay.id, {
                              cover: event.target.value,
                            })
                          }
                          className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface p-1"
                          aria-label="Cover colour behind replaced text"
                        />
                      </label>
                    ) : (
                      <label className="block">
                        <span className="text-[11.5px] font-medium text-faint">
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
                    )}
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
                        "h-7 px-2 text-[12px] font-bold",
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
                        "h-7 px-2 text-[12px] italic",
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
                          "h-7 px-2 text-[11.5px] capitalize",
                        )}
                      >
                        {align}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="text-[11.5px] font-medium text-faint">
                        {selectedOverlay.lineId ? "Width (pt)" : "Rotation"}
                      </span>
                      {selectedOverlay.lineId ? (
                        <input
                          type="number"
                          min={20}
                          value={Math.round(selectedOverlay.width)}
                          onChange={(event) =>
                            updateOverlay(selectedOverlay.id, {
                              width: Math.max(20, Number(event.target.value) || 20),
                            })
                          }
                          className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface px-1.5 text-[12px] text-text outline-none focus:border-accent/50"
                        />
                      ) : (
                        <select
                          value={selectedOverlay.rotation}
                          onChange={(event) =>
                            updateOverlay(selectedOverlay.id, {
                              rotation: Number(event.target.value),
                            })
                          }
                          className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface px-1.5 text-[12px] text-text outline-none focus:border-accent/50"
                        >
                          <option value={0}>0°</option>
                          <option value={90}>90°</option>
                          <option value={180}>180°</option>
                          <option value={270}>270°</option>
                        </select>
                      )}
                    </label>
                    <label className="block">
                      <span className="text-[11.5px] font-medium text-faint">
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
                        className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface px-1.5 text-[12px] text-text outline-none focus:border-accent/50"
                      />
                    </label>
                  </div>
                  {!selectedOverlay.lineId ? (
                    <div className="grid grid-cols-2 gap-2">
                      <label className="block">
                        <span className="text-[11.5px] font-medium text-faint">Width (pt)</span>
                        <input
                          type="number"
                          min={20}
                          value={Math.round(selectedOverlay.width)}
                          onChange={(event) =>
                            updateOverlay(selectedOverlay.id, {
                              width: Math.max(20, Number(event.target.value) || 20),
                            })
                          }
                          className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface px-1.5 text-[12px] text-text outline-none focus:border-accent/50"
                        />
                      </label>
                      <label className="block">
                        <span className="text-[11.5px] font-medium text-faint">Height (pt)</span>
                        <input
                          type="number"
                          min={16}
                          value={Math.round(selectedOverlay.height)}
                          onChange={(event) =>
                            updateOverlay(selectedOverlay.id, {
                              height: Math.max(16, Number(event.target.value) || 16),
                            })
                          }
                          className="mt-0.5 h-8 w-full rounded-[6px] border border-border bg-surface px-1.5 text-[12px] text-text outline-none focus:border-accent/50"
                        />
                      </label>
                    </div>
                  ) : null}
                </div>
              ) : (
                <p className="mt-2 rounded-[7px] border border-dashed border-border px-2.5 py-4 text-center text-[12px] text-faint">
                  Click text on the page to edit it, or select an edit to adjust
                  its properties.
                </p>
              )}
            </Card>
          </div>

          <ConversionPrivacyDisclosure mode="browser">
            <p className="mt-1.5 text-[11.5px] text-faint">
              Standard PDF fonts support Latin/WinAnsi text. Unsupported characters
              produce a clear export error rather than silent corruption.
            </p>
          </ConversionPrivacyDisclosure>

          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[14px] font-medium text-text">
                  Export the edited PDF
                </p>
                <p className="mt-0.5 text-[12.5px] text-muted">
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
