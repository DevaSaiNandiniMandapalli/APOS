import { useEffect, useRef, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { buttonClasses } from "@/components/ui/Button";
import { ToolShell, ToolStep } from "@/components/processing/ToolShell";
import { ConversionDropzone } from "@/components/conversion/ConversionDropzone";
import { ConversionErrorPanel } from "@/components/conversion/ConversionError";
import { ConversionProgressPanel } from "@/components/conversion/ConversionProgress";
import { ConversionNote } from "@/components/conversion/ConversionOptions";
import {
  ConversionError,
  toConversionError,
} from "@/core/conversion/conversion-errors";
import type { ConversionProgress } from "@/core/conversion/conversion-types";
import { formatBytes } from "@/core/engine/processing-limits";
import { performSecurityOperation } from "@/core/security/security-client";
import type { SecurityOperationResult } from "@/core/security/security-types";
import {
  FileDetails,
  SecurityResult,
} from "@/components/security/SecurityComponents";

type Profile = "lossless" | "compact";

const PROFILES: Array<{
  id: Profile;
  label: string;
  description: string;
}> = [
  {
    id: "lossless",
    label: "Lossless",
    description:
      "Recompress page content streams and rewrite the PDF structure. No image quality is changed.",
  },
  {
    id: "compact",
    label: "Compact (lossless)",
    description:
      "Lossless compression plus duplicate/unreferenced object cleanup. Still no image downsampling or lossy JPEG recompression.",
  },
];

export function OptimizePdfTool() {
  const [file, setFile] = useState<File | null>(null);
  const [profile, setProfile] = useState<Profile>("lossless");
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<ConversionProgress | null>(null);
  const [error, setError] = useState<ConversionError | null>(null);
  const [result, setResult] = useState<SecurityOperationResult | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  const clearObjectUrl = () => {
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    objectUrlRef.current = null;
  };

  useEffect(
    () => () => {
      abortRef.current?.abort();
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    },
    [],
  );

  const reset = () => {
    abortRef.current?.abort();
    clearObjectUrl();
    setFile(null);
    setResult(null);
    setError(null);
    setProgress(null);
    setRunning(false);
  };

  const run = async () => {
    if (!file) return;
    setError(null);
    setResult(null);
    clearObjectUrl();
    setRunning(true);
    setProgress({
      phase: "preparing",
      percent: 1,
      message: "Measuring the source PDF structure.",
    });
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const next = await performSecurityOperation(
        "optimize",
        file,
        { profile },
        { signal: controller.signal, onProgress: setProgress },
      );
      objectUrlRef.current = next.output.objectUrl;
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
      current ? { ...current, phase: "cancelled", message: "Optimization cancelled." } : null,
    );
  };

  const originalBytes = Number(result?.summary.originalBytes ?? 0);
  const outputBytes = Number(result?.summary.outputBytes ?? 0);
  const saved = Number(result?.summary.bytesSaved ?? 0);
  const percent = Number(result?.summary.percentReduction ?? 0);
  const outputLarger = result?.summary.outputLarger === true;

  return (
    <ToolShell
      title="Optimize PDF"
      description="Apply real lossless structural optimization, measure the actual byte result, and report honestly if the output becomes larger."
      icon="Boxes"
      mode="local-service"
      aside={
        <>
          <Card>
            <h2 className="text-[13px] font-semibold text-text">
              Enabled profiles
            </h2>
            <ul className="mt-1.5 space-y-1 text-[11px] leading-relaxed text-muted">
              <li>
                <span className="font-medium text-text">Lossless</span>: content
                stream compression and structural rewrite.
              </li>
              <li>
                <span className="font-medium text-text">Compact</span>: adds
                duplicate and unreferenced object cleanup.
              </li>
              <li>
                Lossy image downsampling is not enabled in this phase.
              </li>
            </ul>
          </Card>
          <Card className="border-warning/30 bg-warning-soft/40">
            <h2 className="text-[13px] font-semibold text-text">
              Real measurement
            </h2>
            <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
              Small or already-compressed PDFs can grow after a structural
              rewrite. APOS reports the real bytes rather than promising
              compression.
            </p>
          </Card>
        </>
      }
    >
      {result ? (
        <SecurityResult
          result={result}
          title={outputLarger ? "Optimized PDF is ready (larger than source)" : "Optimized PDF is ready"}
          onReset={reset}
        >
          <Card
            className={
              outputLarger
                ? "border-warning/30 bg-warning-soft/40"
                : "border-success/30 bg-success-soft/40"
            }
          >
            <h2 className="text-[13px] font-semibold text-text">
              Actual size result
            </h2>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-[7px] bg-surface/70 px-2.5 py-2">
                <p className="text-[10.5px] text-faint">Original</p>
                <p className="text-[12.5px] font-semibold text-text">
                  {formatBytes(originalBytes)}
                </p>
              </div>
              <div className="rounded-[7px] bg-surface/70 px-2.5 py-2">
                <p className="text-[10.5px] text-faint">Output</p>
                <p className="text-[12.5px] font-semibold text-text">
                  {formatBytes(outputBytes)}
                </p>
              </div>
              <div className="rounded-[7px] bg-surface/70 px-2.5 py-2">
                <p className="text-[10.5px] text-faint">Bytes saved</p>
                <p className="text-[12.5px] font-semibold text-text">
                  {saved > 0 ? `-${formatBytes(saved)}` : `+${formatBytes(Math.abs(saved))}`}
                </p>
              </div>
              <div className="rounded-[7px] bg-surface/70 px-2.5 py-2">
                <p className="text-[10.5px] text-faint">Reduction</p>
                <p className="text-[12.5px] font-semibold text-text">
                  {percent}%
                </p>
              </div>
            </div>
            <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
              {outputLarger
                ? "The output is larger than the source. APOS preserved the real result instead of claiming a reduction."
                : "The output is smaller than the source. Page count and page dimensions were re-checked before download."}
            </p>
          </Card>
        </SecurityResult>
      ) : null}
      {error ? <ConversionErrorPanel error={error} /> : null}
      {running && progress ? (
        <ConversionProgressPanel progress={progress} onCancel={cancel} />
      ) : null}

      {!file ? (
        <ToolStep
          step={1}
          title="Choose a PDF to optimize"
          description="The source is measured first, then rewritten losslessly in an isolated local workspace."
        >
          <ConversionDropzone
            accept=".pdf,application/pdf"
            onFiles={(files) => {
              const next = files[0];
              if (!next) return;
              clearObjectUrl();
              setFile(next);
              setResult(null);
              setError(null);
            }}
            disabled={running}
            title="Drop a PDF to optimize"
            hint="PDF only · lossless profiles"
            note="No image quality is changed. Output size is measured."
            icon="Boxes"
            inputLabel="Choose a PDF to optimize"
          />
        </ToolStep>
      ) : (
        <>
          <FileDetails file={file} onReplace={reset} />
          <ToolStep
            step={2}
            title="Optimization profile"
            description="Only profiles with a real implementation are enabled. Balanced/lossy image optimization is intentionally unavailable."
          >
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {PROFILES.map((item) => (
                <label
                  key={item.id}
                  className={
                    "cursor-pointer rounded-[8px] border px-3 py-2.5 " +
                    (profile === item.id
                      ? "border-accent bg-accent-soft/40"
                      : "border-border bg-surface-2")
                  }
                >
                  <span className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="optimize-profile"
                      checked={profile === item.id}
                      onChange={() => setProfile(item.id)}
                      disabled={running}
                      className="size-3.5 accent-[var(--color-accent)]"
                    />
                    <span className="text-[12.5px] font-medium text-text">
                      {item.label}
                    </span>
                  </span>
                  <span className="mt-1 block text-[10.5px] leading-relaxed text-muted">
                    {item.description}
                  </span>
                </label>
              ))}
            </div>
            <ConversionNote>
              Lossy image downsampling, JPEG quality selection and rasterization
              are not offered here because those operations are not implemented
              in this phase.
            </ConversionNote>
          </ToolStep>
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[13px] font-medium text-text">
                  Optimize and measure
                </p>
                <p className="mt-0.5 text-[11.5px] text-muted">
                  Source unchanged · page count and dimensions validated
                </p>
              </div>
              <button
                type="button"
                onClick={() => void run()}
                disabled={running}
                className={buttonClasses("primary", "md")}
              >
                <Icon name="Boxes" className="size-4" />
                Optimize PDF
              </button>
            </div>
          </Card>
        </>
      )}
    </ToolShell>
  );
}
