import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { AnnotationMode } from "pdfjs-dist";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import type { PDFDocumentProxy } from "@/core/pdf/pdfjs";
import {
  regionFromPoints,
  selectionRectsToRegions,
  type NormalizedRect,
  type RedactRegion,
} from "@/core/redact/redact-geometry";

interface RedactPageViewProps {
  pdf: PDFDocumentProxy | null;
  pageNumber: number;
  zoom: number;
  regions: RedactRegion[];
  mode: "area" | "text";
  previewBlackout: boolean;
  onAddRegion: (rect: NormalizedRect) => void;
  onAddRegions: (rects: NormalizedRect[]) => void;
  disabled?: boolean;
}

interface TextItemLike {
  str?: string;
  transform?: number[];
  width?: number;
  height?: number;
  dir?: string;
}

function applyMatrix(
  m1: number[],
  m2: number[],
): [number, number, number, number, number, number] {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

function buildTextLayer(
  container: HTMLDivElement,
  items: TextItemLike[],
  viewportTransform: number[],
  scale: number,
): boolean {
  container.replaceChildren();
  let added = 0;
  let truncated = false;
  for (const item of items) {
    if (added >= 5_000) {
      truncated = true;
      break;
    }
    if (!item.str || !item.str.trim() || !item.transform) continue;
    const tx = applyMatrix(viewportTransform, item.transform);
    const fontHeight = Math.max(1, Math.hypot(tx[2], tx[3]));
    const angle = Math.atan2(tx[1], tx[0]);
    const ascent = fontHeight * 0.8;
    let left = tx[4];
    let top = tx[5] - ascent;
    if (Math.abs(angle) > 0.001) {
      left += ascent * Math.sin(angle);
      top -= ascent * Math.cos(angle);
    }
    const span = document.createElement("span");
    span.textContent = item.str;
    span.dir = item.dir ?? "ltr";
    span.style.position = "absolute";
    span.style.left = `${left}px`;
    span.style.top = `${top}px`;
    span.style.width = `${Math.max(1, (item.width ?? 0) * scale)}px`;
    span.style.height = `${fontHeight}px`;
    span.style.fontSize = `${fontHeight}px`;
    span.style.lineHeight = "1";
    span.style.fontFamily = "sans-serif";
    span.style.whiteSpace = "pre";
    span.style.overflow = "hidden";
    span.style.color = "transparent";
    span.style.cursor = "text";
    span.style.userSelect = "text";
    span.style.transformOrigin = "0 0";
    span.style.transform = `rotate(${angle}rad)`;
    span.setAttribute("role", "presentation");
    container.append(span);
    added += 1;
  }
  return truncated;
}

export function RedactPageView({
  pdf,
  pageNumber,
  zoom,
  regions,
  mode,
  previewBlackout,
  onAddRegion,
  onAddRegions,
  disabled = false,
}: RedactPageViewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const textLayerRef = useRef<HTMLDivElement>(null);
  const [surface, setSurface] = useState({ width: 0, height: 0 });
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [renderedPage, setRenderedPage] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [truncated, setTruncated] = useState(false);
  const [draft, setDraft] = useState<NormalizedRect | null>(null);
  const [drawing, setDrawing] = useState(false);
  const dragStart = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!pdf || !canvasRef.current || !textLayerRef.current) return;
    let cancelled = false;
    let renderTask: { cancel: () => void } | null = null;
    setStatus("loading");
    setRenderedPage(0);
    setError(null);
    setTruncated(false);
    setDraft(null);

    const render = async () => {
      try {
        const page = await pdf.getPage(pageNumber);
        if (cancelled) {
          page.cleanup();
          return;
        }
        const viewport = page.getViewport({ scale: zoom });
        const pixelRatio = Math.min(2, window.devicePixelRatio || 1);
        const renderViewport = page.getViewport({ scale: zoom * pixelRatio });
        const canvas = canvasRef.current;
        const textLayer = textLayerRef.current;
        if (!canvas || !textLayer) {
          page.cleanup();
          return;
        }
        setSurface({ width: viewport.width, height: viewport.height });
        canvas.width = Math.max(1, Math.floor(renderViewport.width));
        canvas.height = Math.max(1, Math.floor(renderViewport.height));
        canvas.style.width = `${viewport.width}px`;
        canvas.style.height = `${viewport.height}px`;
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Canvas rendering is unavailable.");
        renderTask = page.render({
          canvas,
          canvasContext: context,
          viewport: renderViewport,
          intent: "display",
          annotationMode: AnnotationMode.ENABLE,
          background: "rgb(255,255,255)",
        });
        await (renderTask as unknown as { promise: Promise<void> }).promise;
        if (cancelled) return;
        const content = await page.getTextContent();
        if (cancelled) return;
        setTruncated(
          buildTextLayer(
            textLayer,
            content.items as TextItemLike[],
            viewport.transform,
            zoom,
          ),
        );
        page.cleanup();
        setRenderedPage(pageNumber);
        setStatus("ready");
      } catch (cause) {
        if (cancelled) return;
        const message = cause instanceof Error ? cause.message : String(cause);
        setError(
          /password|encrypt/i.test(message)
            ? "This PDF is password-protected."
            : "The page preview could not be rendered.",
        );
        setStatus("error");
      }
    };

    void render();
    return () => {
      cancelled = true;
      renderTask?.cancel();
      textLayerRef.current?.replaceChildren();
    };
  }, [pdf, pageNumber, zoom]);

  const ready = status === "ready" && renderedPage === pageNumber;

  const normalizedPoint = (event: ReactPointerEvent<HTMLDivElement>) => {
    const surfaceNode = surfaceRef.current;
    if (!surfaceNode) return { x: 0, y: 0 };
    const rect = surfaceNode.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)),
    };
  };

  const startDraw = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (disabled || mode !== "area" || !ready) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = normalizedPoint(event);
    dragStart.current = point;
    setDraft(regionFromPoints(point, point));
    setDrawing(true);
  };

  const moveDraw = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!drawing || !dragStart.current) return;
    const point = normalizedPoint(event);
    setDraft(regionFromPoints(dragStart.current, point));
  };

  const endDraw = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!drawing || !dragStart.current) return;
    const point = normalizedPoint(event);
    const rect = regionFromPoints(dragStart.current, point);
    dragStart.current = null;
    setDrawing(false);
    setDraft(null);
    if (rect.width >= 0.004 && rect.height >= 0.004) {
      onAddRegion(rect);
    }
  };

  const handleTextSelection = () => {
    if (disabled || mode !== "text" || !surfaceRef.current) return;
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || selection.toString().trim() === "") {
      return;
    }
    const rects: DOMRect[] = [];
    for (let index = 0; index < selection.rangeCount; index += 1) {
      const range = selection.getRangeAt(index);
      rects.push(...Array.from(range.getClientRects()));
    }
    const surfaceRect = surfaceRef.current.getBoundingClientRect();
    const next = selectionRectsToRegions(rects, {
      left: surfaceRect.left,
      top: surfaceRect.top,
      width: surfaceRect.width,
      height: surfaceRect.height,
    });
    if (next.length > 0) {
      onAddRegions(next);
      selection.removeAllRanges();
    }
  };

  return (
    <div className="min-w-0">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[11.5px] text-muted">
          <Icon
            name={mode === "area" ? "SquareDashed" : "ScanText"}
            className="size-3.5"
          />
          {mode === "area"
            ? "Drag a rectangle over content to redact."
            : "Select text on the page to mark it. Selection is converted to blackout regions."}
        </div>
        {status === "loading" ? (
          <span className="inline-flex items-center gap-1.5 text-[11px] text-faint">
            <Icon name="LoaderCircle" className="size-3.5 animate-spin" />
            Rendering page.
          </span>
        ) : null}
      </div>
      <div className="max-w-full overflow-auto rounded-[10px] border border-border bg-surface-3/50 p-2 sm:p-3">
        <div
          ref={surfaceRef}
          className={cn(
            "relative mx-auto bg-white shadow-[var(--shadow-sm)]",
            mode === "area" ? "cursor-crosshair" : "cursor-text",
          )}
          style={{
            width: surface.width ? `${surface.width}px` : 280,
            height: surface.height ? `${surface.height}px` : 360,
          }}
          aria-label={`Page ${pageNumber} redaction surface`}
          onMouseUp={mode === "text" ? handleTextSelection : undefined}
        >
          <canvas
            ref={canvasRef}
            className="absolute inset-0 block"
            aria-hidden="true"
          />
          <div
            ref={textLayerRef}
            className={cn(
              "apos-redact-text-layer absolute inset-0 overflow-hidden",
              mode === "text" ? "pointer-events-auto" : "pointer-events-none",
            )}
            aria-label={`Selectable text for page ${pageNumber}`}
          />
          {regions.map((region) => (
            <div
              key={region.id}
              className={cn(
                "pointer-events-none absolute border border-red-500/80",
                previewBlackout ? "bg-black" : "bg-red-500/10",
              )}
              style={{
                left: `${region.x * 100}%`,
                top: `${region.y * 100}%`,
                width: `${region.width * 100}%`,
                height: `${region.height * 100}%`,
              }}
              title="Pending redaction"
            />
          ))}
          {draft ? (
            <div
              className="pointer-events-none absolute border border-red-500 bg-red-500/20"
              style={{
                left: `${draft.x * 100}%`,
                top: `${draft.y * 100}%`,
                width: `${draft.width * 100}%`,
                height: `${draft.height * 100}%`,
              }}
            />
          ) : null}
          {mode === "area" ? (
            <div
              className="absolute inset-0 touch-none"
              onPointerDown={startDraw}
              onPointerMove={moveDraw}
              onPointerUp={endDraw}
              onPointerCancel={() => {
                dragStart.current = null;
                setDrawing(false);
                setDraft(null);
              }}
              aria-label={`Draw redaction on page ${pageNumber}`}
              aria-disabled={!ready}
              data-ready={ready}
            />
          ) : null}
          {status === "error" ? (
            <div className="absolute inset-0 flex items-center justify-center bg-surface/90 p-4 text-center">
              <p className="text-[12px] text-danger">{error}</p>
            </div>
          ) : null}
          {status === "loading" ? (
            <div className="absolute inset-0 flex items-center justify-center bg-white/55">
              <span className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1.5 text-[11.5px] text-muted">
                <Icon name="LoaderCircle" className="size-3.5 animate-spin" />
                Rendering page {pageNumber}.
              </span>
            </div>
          ) : null}
        </div>
      </div>
      {truncated ? (
        <p className="mt-2 text-[10.5px] text-warning">
          This page has more than 5,000 text items. Text selection is limited;
          rectangular marking still covers the full page.
        </p>
      ) : null}
    </div>
  );
}
