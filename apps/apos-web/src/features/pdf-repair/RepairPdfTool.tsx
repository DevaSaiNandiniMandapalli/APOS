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
import { performSecurityOperation } from "@/core/security/security-client";
import type { SecurityOperationResult } from "@/core/security/security-types";
import {
  FileDetails,
  SecurityResult,
} from "@/components/security/SecurityComponents";

export function RepairPdfTool() {
  const [file, setFile] = useState<File | null>(null);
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
      message: "Inspecting the PDF structure locally.",
    });
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const next = await performSecurityOperation("repair", file, {}, {
        signal: controller.signal,
        onProgress: setProgress,
      });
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
      current ? { ...current, phase: "cancelled", message: "Repair cancelled." } : null,
    );
  };

  const pagesBefore = result?.summary.pagesBefore;
  const pagesAfter = result?.summary.pagesAfter;

  return (
    <ToolShell
      title="Repair PDF"
      description="Rebuild damaged cross-reference and object structures in a new PDF. The engine reports what it found and does not invent missing pages or content."
      icon="Wrench"
      mode="local-service"
      aside={
        <>
          <Card>
            <h2 className="text-[13px] font-semibold text-text">
              What repair can do
            </h2>
            <ul className="mt-1.5 space-y-1 text-[11px] leading-relaxed text-muted">
              <li>Rebuild a damaged or missing cross-reference table.</li>
              <li>Rewrite recoverable object references.</li>
              <li>Recover a readable page tree when objects still exist.</li>
              <li>Reopen the output and compare page counts.</li>
            </ul>
          </Card>
          <Card className="border-warning/30 bg-warning-soft/40">
            <h2 className="text-[13px] font-semibold text-text">
              What repair cannot do
            </h2>
            <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
              It cannot reconstruct deleted page content or corrupted embedded
              images. An unrecoverable file returns a clear error instead of a
              PDF containing empty pages.
            </p>
          </Card>
        </>
      }
    >
      {result ? (
        <SecurityResult
          result={result}
          title="Repaired PDF is ready"
          onReset={reset}
        >
          <Card>
            <h2 className="text-[13px] font-semibold text-text">Page recovery</h2>
            <p className="mt-1 text-[12px] text-muted">
              Source pages:{" "}
              <span className="font-semibold text-text">{String(pagesBefore ?? "-")}</span>{" "}
              · Repaired pages:{" "}
              <span className="font-semibold text-text">{String(pagesAfter ?? "-")}</span>
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-faint">
              The repaired file was reopened by the engine. Page equality is
              required before the output is returned.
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
          title="Choose a damaged PDF"
          description="APOS validates the source, attempts a structural rebuild, then validates the output by reopening it."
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
            title="Drop a damaged PDF"
            hint="PDF only · source is preserved"
            note="Recovery is best-effort; not every corrupted file is recoverable."
            icon="Wrench"
            inputLabel="Choose a damaged PDF"
          />
        </ToolStep>
      ) : (
        <>
          <FileDetails file={file} onReplace={reset} />
          <ToolStep
            step={2}
            title="Structural recovery"
            description="The engine detects startxref/EOF problems, rebuilds the file structure from recoverable objects, and reports warnings."
          >
            <ConversionNote>
              Repair is not data carving. If page objects are missing, APOS
              reports the file as unrecoverable rather than creating blank
              replacement pages.
            </ConversionNote>
          </ToolStep>
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[13px] font-medium text-text">
                  Inspect and rebuild
                </p>
                <p className="mt-0.5 text-[11.5px] text-muted">
                  Source unchanged · validated new PDF · detailed warnings
                </p>
              </div>
              <button
                type="button"
                onClick={() => void run()}
                disabled={running}
                className={buttonClasses("primary", "md")}
              >
                <Icon name="Wrench" className="size-4" />
                Repair PDF
              </button>
            </div>
          </Card>
        </>
      )}
    </ToolShell>
  );
}
