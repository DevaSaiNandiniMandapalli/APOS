import { useState } from "react";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { buttonClasses } from "@/components/ui/Button";
import { ToolShell, ToolStep } from "@/components/processing/ToolShell";
import { ConversionDropzone } from "@/components/conversion/ConversionDropzone";
import { ConversionErrorPanel } from "@/components/conversion/ConversionError";
import { ConversionNote } from "@/components/conversion/ConversionOptions";
import {
  ConversionError,
  toConversionError,
} from "@/core/conversion/conversion-errors";
import {
  analyzeBatchFile,
  buildBatchPlan,
  type BatchIntelPlan,
  type IntelVerdict,
} from "@/core/batch-intel/batch-intel";

const _VERDICT_STYLE: Record<IntelVerdict, string> = {
  ok: "text-success",
  warning: "text-warning",
  error: "text-danger",
};

const _VERDICT_LABEL: Record<IntelVerdict, string> = {
  ok: "ready",
  warning: "check",
  error: "excluded",
};

export function BatchIntelTool() {
  const [plan, setPlan] = useState<BatchIntelPlan | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<ConversionError | null>(null);

  const reset = () => {
    setPlan(null);
    setError(null);
  };

  const run = async (files: File[]) => {
    if (files.length === 0) return;
    setError(null);
    setRunning(true);
    try {
      const intel = [];
      for (const file of files) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        intel.push(analyzeBatchFile(file.name, bytes));
      }
      setPlan(buildBatchPlan(intel));
    } catch (cause) {
      setError(toConversionError(cause));
    } finally {
      setRunning(false);
    }
  };

  return (
    <ToolShell
      title="Batch Intelligence"
      description="A pre-flight check for mixed file batches: every file is classified from its actual bytes (not its extension), problem files are flagged before they waste a conversion run, and each file gets a recommended APOS route. The plan proposes - it does not convert."
      icon="Sparkles"
      mode="browser"
      aside={
        <Card>
          <h2 className="text-[13px] font-semibold text-text">
            Bytes over names
          </h2>
          <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
            A file renamed to .pdf is not a PDF. Batch Intelligence reads
            magic signatures, so mismatches are caught before conversion -
            and encrypted PDFs, empty files and oversized inputs are flagged
            up front.
          </p>
        </Card>
      }
    >
      {error ? <ConversionErrorPanel error={error} /> : null}

      {!plan ? (
        <ToolStep
          step={1}
          title="Drop a batch to plan"
          description="Files are inspected locally; nothing is uploaded. Drop 2-20+ mixed files."
        >
          <ConversionDropzone
            accept="*"
            multiple
            onFiles={(files) => void run(files)}
            disabled={running}
            title="Drop files for a batch plan"
            hint="Any format · read-only inspection"
            note="PDF, Word/Excel/PowerPoint, images, text and HTML are classified; unknown formats are honestly excluded."
            icon="Sparkles"
            inputLabel="Choose files"
          />
        </ToolStep>
      ) : (
        <>
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[13px] font-medium text-text">
                {plan.summary.total} file(s) · {plan.summary.ok} ready ·{" "}
                {plan.summary.warnings} with warnings · {plan.summary.errors}{" "}
                excluded
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={reset}
                  className={buttonClasses("secondary", "sm")}
                >
                  Plan another batch
                </button>
              </div>
            </div>
          </Card>

          <Card>
            <h2 className="text-[13px] font-semibold text-text">Advice</h2>
            <ul className="mt-1.5 space-y-1.5">
              {plan.advice.map((line) => (
                <li key={line} className="flex gap-1.5 text-[11.5px] leading-relaxed text-muted">
                  <Icon name="Lightbulb" className="mt-0.5 size-3.5 shrink-0 text-warning" />
                  {line}
                </li>
              ))}
            </ul>
            {plan.summary.routes.length > 0 ? (
              <p className="mt-2 text-[11px] text-faint">
                Routes: {plan.summary.routes.map((route) => `${route.route} (${route.count})`).join(" · ")}
              </p>
            ) : null}
          </Card>

          <Card>
            <h2 className="text-[13px] font-semibold text-text">Per-file plan</h2>
            <ul className="mt-2 space-y-2">
              {plan.files.map((file) => (
                <li
                  key={file.fileName}
                  className="rounded-[10px] border border-line bg-surface/60 p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="min-w-0 truncate text-[12.5px] font-medium text-text">
                      {file.fileName}
                    </p>
                    <span className={`text-[11px] font-semibold ${_VERDICT_STYLE[file.verdict]}`}>
                      {_VERDICT_LABEL[file.verdict]}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-muted">
                    {file.kindLabel} · {(file.sizeBytes / 1024).toFixed(1)} KB → {file.recommendedTool}
                  </p>
                  <p className="mt-0.5 text-[10.5px] text-faint">{file.suggestedSettings}</p>
                  {file.flags.map((flag) => (
                    <p key={flag.id} className="mt-1 flex gap-1.5 text-[11px] leading-relaxed text-warning">
                      <Icon name="TriangleAlert" className="mt-0.5 size-3.5 shrink-0" />
                      {flag.detail}
                    </p>
                  ))}
                </li>
              ))}
            </ul>
          </Card>
          <ConversionNote>
            The plan runs no conversion. Use the recommended tools - or Chat
            Convert / Batch Convert - to execute the routes it proposes.
          </ConversionNote>
        </>
      )}
    </ToolShell>
  );
}
