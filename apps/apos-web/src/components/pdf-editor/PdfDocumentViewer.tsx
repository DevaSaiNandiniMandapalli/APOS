import { useEffect, useRef, useState, type ReactNode } from "react";
import { getDocument, type PDFDocumentProxy } from "@/core/pdf/pdfjs";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";

export interface PdfViewMetrics {
  width: number;
  height: number;
  scale: number;
  pageWidthPt: number;
  pageHeightPt: number;
  rotation: number;
}

interface PdfDocumentViewerProps {
  file: File;
  pageNumber: number;
  zoom: number;
  fitWidth?: boolean;
  onPageCount?: (pageCount: number) => void;
  onMetrics?: (metrics: PdfViewMetrics) => void;
  /** Receives the rendered page canvas (for pixel sampling); null on unmount. */
  onCanvas?: (canvas: HTMLCanvasElement | null) => void;
  renderOverlay?: (metrics: PdfViewMetrics) => ReactNode;
  className?: string;
  ariaLabel?: string;
}

export function PdfDocumentViewer({
  file,
  pageNumber,
  zoom,
  fitWidth = false,
  onPageCount,
  onMetrics,
  onCanvas,
  renderOverlay,
  className,
  ariaLabel = "PDF page preview",
}: PdfDocumentViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [containerWidth, setContainerWidth] = useState(0);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [metrics, setMetrics] = useState<PdfViewMetrics | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const callbacksRef = useRef({ onPageCount, onMetrics, onCanvas });

  useEffect(() => {
    callbacksRef.current = { onPageCount, onMetrics, onCanvas };
  }, [onPageCount, onMetrics, onCanvas]);

  useEffect(() => {
    return () => callbacksRef.current.onCanvas?.(null);
  }, []);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const update = () => setContainerWidth(element.clientWidth);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let cancelled = false;
    let loadingTask: ReturnType<typeof getDocument> | null = null;
    setPdf(null);
    setMetrics(null);
    setStatus("loading");
    setError(null);
    const load = async () => {
      try {
        const buffer = await file.arrayBuffer();
        loadingTask = getDocument({ data: new Uint8Array(buffer) });
        const document = await loadingTask.promise;
        if (cancelled) return;
        callbacksRef.current.onPageCount?.(document.numPages);
        setPdf(document);
      } catch (cause) {
        if (cancelled) return;
        const message = cause instanceof Error ? cause.message : String(cause);
        if (/password|encrypt/i.test(message)) {
          setError("This PDF is password-protected and cannot be previewed.");
        } else {
          setError("The PDF could not be rendered.");
        }
        setStatus("error");
      }
    };
    void load();
    return () => {
      cancelled = true;
      void loadingTask?.destroy();
    };
  }, [file]);

  useEffect(() => {
    if (!pdf) return;
    let cancelled = false;
    let renderTask: { cancel: () => void; promise: Promise<unknown> } | null = null;
    const render = async () => {
      try {
        const target = Math.min(Math.max(1, pageNumber), pdf.numPages);
        const page = await pdf.getPage(target);
        if (cancelled) return;
        const base = page.getViewport({ scale: 1 });
        const available = Math.max(160, containerWidth - 24);
        const scale =
          fitWidth && containerWidth > 0
            ? Math.max(0.15, Math.min(3, available / base.width))
            : Math.max(0.15, zoom);
        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        if (!canvas) return;
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        canvas.style.width = `${canvas.width}px`;
        canvas.style.height = `${canvas.height}px`;
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Canvas rendering is unavailable.");
        renderTask = page.render({ canvas, canvasContext: context, viewport });
        await renderTask.promise;
        if (cancelled) return;
        const nextMetrics: PdfViewMetrics = {
          width: canvas.width,
          height: canvas.height,
          scale,
          pageWidthPt: base.width,
          pageHeightPt: base.height,
          rotation: page.rotate ?? 0,
        };
        setMetrics(nextMetrics);
        callbacksRef.current.onMetrics?.(nextMetrics);
        callbacksRef.current.onCanvas?.(canvas);
        setStatus("ready");
      } catch (cause) {
        if (cancelled) return;
        const message = cause instanceof Error ? cause.message : String(cause);
        if (!/cancel/i.test(message)) {
          setError("The PDF page could not be rendered.");
          setStatus("error");
        }
      }
    };
    void render();
    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pdf, pageNumber, zoom, fitWidth, containerWidth]);

  return (
    <div
      ref={containerRef}
      className={cn(
        "min-h-[320px] overflow-auto rounded-[10px] border border-border bg-surface-3/60 p-3",
        className,
      )}
    >
      {status === "loading" ? (
        <div className="flex min-h-[300px] items-center justify-center gap-2 text-[13px] text-muted">
          <Icon name="LoaderCircle" className="size-4 animate-spin" />
          Rendering page…
        </div>
      ) : null}
      {status === "error" ? (
        <div className="flex min-h-[300px] items-center justify-center px-4 text-center text-[13px] text-danger">
          {error}
        </div>
      ) : null}
      <div
        className={cn(
          "relative mx-auto bg-white shadow-sm",
          status !== "ready" && "hidden",
        )}
        style={{
          width: metrics?.width ?? 0,
          height: metrics?.height ?? 0,
        }}
        aria-label={ariaLabel}
      >
        <canvas ref={canvasRef} className="block" />
        {metrics && renderOverlay ? (
          <div className="absolute inset-0">{renderOverlay(metrics)}</div>
        ) : null}
      </div>
    </div>
  );
}
