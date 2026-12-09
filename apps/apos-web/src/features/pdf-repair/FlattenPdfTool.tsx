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

export function FlattenPdfTool() {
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
      message: "Detecting AcroForm fields locally.",
    });
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const next = await performSecurityOperation("flatten", file, {}, {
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
      current ? { ...current, phase: "cancelled", message: "Flattening cancelled." } : null,
    );
  };

  const annotationTypes = result?.summary.annotationTypes as
    | Record<string, number>
    | undefined;

  return (
    <ToolShell
      title="Flatten PDF"
      description="Flatten supported AcroForm form fields into permanent page content. Non-form annotations are preserved and reported, not silently claimed as flattened."
      icon="Layers"
      mode="local-service"
      aside={
        <>
          <Card>
            <h2 className="text-[14px] font-semibold text-text">
              Mode: forms only
            </h2>
            <ul className="mt-1.5 space-y-1 text-[12px] leading-relaxed text-muted">
              <li>AcroForm text fields, checkboxes and choice fields.</li>
              <li>Field appearances are written into page content.</li>
              <li>Widget annotations are removed after flattening.</li>
              <li>Other annotations are preserved and counted.</li>
              <li>The output is reopened and must have no form fields.</li>
            </ul>
          </Card>
          <Card className="border-warning/30 bg-warning-soft/40">
            <h2 className="text-[14px] font-semibold text-text">
              Not enabled
            </h2>
            <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
              Annotation flattening and page rasterization are not implemented
              in this phase. Rasterization would be lossy and is not the default.
            </p>
          </Card>
        </>
      }
    >
      {result ? (
        <SecurityResult
          result={result}
          title="Flattened PDF is ready"
          onReset={reset}
        >
          <Card>
            <h2 className="text-[14px] font-semibold text-text">
              Flattening report
            </h2>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-[7px] bg-surface-2 px-2.5 py-2">
                <p className="text-[11.5px] text-faint">Fields detected</p>
                <p className="text-[13.5px] font-semibold text-text">
                  {String(result.summary.fieldsDetected ?? "-")}
                </p>
              </div>
              <div className="rounded-[7px] bg-surface-2 px-2.5 py-2">
                <p className="text-[11.5px] text-faint">Fields flattened</p>
                <p className="text-[13.5px] font-semibold text-text">
                  {String(result.summary.fieldsFlattened ?? "-")}
                </p>
              </div>
              <div className="rounded-[7px] bg-surface-2 px-2.5 py-2">
                <p className="text-[11.5px] text-faint">Other annotations</p>
                <p className="text-[13.5px] font-semibold text-text">
                  {String(result.summary.annotationsRemaining ?? "-")}
                </p>
              </div>
              <div className="rounded-[7px] bg-surface-2 px-2.5 py-2">
                <p className="text-[11.5px] text-faint">Rasterized</p>
                <p className="text-[13.5px] font-semibold text-text">No</p>
              </div>
            </div>
            {annotationTypes && Object.keys(annotationTypes).length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {Object.entries(annotationTypes).map(([type, count]) => (
                  <span
                    key={type}
                    className="rounded-full border border-border bg-surface px-2 py-0.5 text-[11.5px] text-muted"
                  >
                    {type}: {count}
                  </span>
                ))}
              </div>
            ) : null}
            <p className="mt-2 text-[12px] leading-relaxed text-muted">
              The source values were preserved as visible appearance. A form
              field that was blank remains blank.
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
          title="Choose a PDF with form fields"
          description="The APOS conversion service detects AcroForm fields, flattens their current appearance and verifies the output."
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
            title="Drop a PDF to flatten"
            hint="PDF with AcroForm fields"
            note="Forms only · non-form annotations are preserved."
            icon="Layers"
            inputLabel="Choose a PDF to flatten"
          />
        </ToolStep>
      ) : (
        <>
          <FileDetails file={file} onReplace={reset} />
          <ToolStep
            step={2}
            title="Flatten form fields"
            description="If no AcroForm fields are detected, the tool returns a clear error rather than producing an unchanged file and claiming success."
          >
            <ConversionNote>
              The current visible field values are baked into the page. The
              output must reopen with zero form fields before it is offered for
              download.
            </ConversionNote>
          </ToolStep>
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[14px] font-medium text-text">
                  Flatten AcroForm fields
                </p>
                <p className="mt-0.5 text-[12.5px] text-muted">
                  Source unchanged · validated output · forms-only report
                </p>
              </div>
              <button
                type="button"
                onClick={() => void run()}
                disabled={running}
                className={buttonClasses("primary", "md")}
              >
                <Icon name="Layers" className="size-4" />
                Flatten PDF
              </button>
            </div>
          </Card>
        </>
      )}
    </ToolShell>
  );
}
