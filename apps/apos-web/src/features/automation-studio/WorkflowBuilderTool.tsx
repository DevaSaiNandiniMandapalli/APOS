import { useEffect, useRef, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Icon } from "@/components/ui/Icon";
import { buttonClasses } from "@/components/ui/Button";
import { ToolShell, ToolStep } from "@/components/processing/ToolShell";
import { ConversionDropzone } from "@/components/conversion/ConversionDropzone";
import { ConversionDownload } from "@/components/conversion/ConversionDownload";
import { ConversionErrorPanel } from "@/components/conversion/ConversionError";
import { ConversionProgressPanel } from "@/components/conversion/ConversionProgress";
import { ConversionSummary } from "@/components/conversion/ConversionSummary";
import { ConversionWarnings } from "@/components/conversion/ConversionWarnings";
import { ConversionNote } from "@/components/conversion/ConversionOptions";
import {
  ConversionError,
  toConversionError,
} from "@/core/conversion/conversion-errors";
import type { ConversionProgress } from "@/core/conversion/conversion-types";
import { formatBytes } from "@/core/engine/processing-limits";
import {
  WORKFLOW_LIMITS,
  runWorkflow,
  type WorkflowResult,
  type WorkflowStep,
} from "@/core/automation/workflow";

export function WorkflowBuilderTool() {
  const [file, setFile] = useState<File | null>(null);
  const [steps, setSteps] = useState<WorkflowStep[]>([]);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<ConversionProgress | null>(null);
  const [fileError, setFileError] = useState<ConversionError | null>(null);
  const [error, setError] = useState<ConversionError | null>(null);
  const [result, setResult] = useState<WorkflowResult | null>(null);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  const clearObjectUrl = () => {
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    objectUrlRef.current = null;
    setObjectUrl(null);
  };
  useEffect(
    () => () => {
      abortRef.current?.abort();
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    },
    [],
  );

  const addFile = async (files: File[]) => {
    const next = files[0];
    if (!next) return;
    setFileError(null);
    setError(null);
    setResult(null);
    clearObjectUrl();
    setFile(null);
    try {
      if (!/\.pdf$/i.test(next.name) || next.size > WORKFLOW_LIMITS.maxBytes) {
        throw new ConversionError(
          "invalid-input",
          `Choose a PDF up to ${formatBytes(WORKFLOW_LIMITS.maxBytes)}.`,
        );
      }
      const head = new Uint8Array(await next.slice(0, 5).arrayBuffer());
      if (String.fromCharCode(...head) !== "%PDF-") {
        throw new ConversionError("invalid-signature", "This file is not a valid PDF.");
      }
      setFile(next);
    } catch (cause) {
      setFileError(toConversionError(cause));
    }
  };

  const addStep = (type: WorkflowStep["type"]) => {
    if (steps.length >= WORKFLOW_LIMITS.maxSteps) {
      setFileError(
        new ConversionError(
          "too-many-steps",
          `Workflow Builder supports at most ${WORKFLOW_LIMITS.maxSteps} steps.`,
        ),
      );
      return;
    }
    const id = crypto.randomUUID();
    let step: WorkflowStep;
    if (type === "rotate") step = { id, type, rotation: 90 };
    else if (type === "watermark")
      step = { id, type, text: "APOS", opacity: 0.18, fontSize: 42, rotation: 45 };
    else if (type === "page-numbers")
      step = { id, type, position: "bottom-center", startNumber: 1, prefix: "" };
    else step = { id, type, top: 12, bottom: 12, left: 12, right: 12 };
    setSteps((current) => [...current, step]);
    setResult(null);
    clearObjectUrl();
  };

  const updateStep = (id: string, patch: Partial<WorkflowStep>) => {
    setSteps((current) =>
      current.map((step) => (step.id === id ? ({ ...step, ...patch } as WorkflowStep) : step)),
    );
    setResult(null);
    clearObjectUrl();
  };

  const moveStep = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= steps.length) return;
    setSteps((current) => {
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
    setResult(null);
    clearObjectUrl();
  };

  const removeStep = (id: string) => {
    setSteps((current) => current.filter((step) => step.id !== id));
    setResult(null);
    clearObjectUrl();
  };

  const reset = () => {
    abortRef.current?.abort();
    clearObjectUrl();
    setFile(null);
    setSteps([]);
    setResult(null);
    setError(null);
    setFileError(null);
    setProgress(null);
    setRunning(false);
  };

  const run = async () => {
    if (!file) return;
    if (steps.length === 0) {
      setFileError(new ConversionError("no-steps", "Add at least one workflow step."));
      return;
    }
    setFileError(null);
    setError(null);
    setResult(null);
    clearObjectUrl();
    setRunning(true);
    setProgress({ phase: "preparing", percent: 2, message: "Preparing the workflow." });
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const next = await runWorkflow(file, steps, {
        signal: controller.signal,
        onProgress: (value) =>
          setProgress({
            phase: "processing",
            percent: value.percent,
            message: value.message,
          }),
      });
      const url = URL.createObjectURL(
        new Blob([next.bytes as BlobPart], { type: "application/pdf" }),
      );
      objectUrlRef.current = url;
      setObjectUrl(url);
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
      current ? { ...current, phase: "cancelled", message: "Workflow cancelled." } : null,
    );
  };

  return (
    <ToolShell
      title="Workflow Builder"
      description="Chain a fixed allowlist of real PDF steps — rotate, watermark, page numbers and crop — into one repeatable browser-local workflow."
      icon="Workflow"
      mode="browser"
      limits={
        <>
          One PDF up to {formatBytes(WORKFLOW_LIMITS.maxBytes)} and at most{" "}
          {WORKFLOW_LIMITS.maxSteps} steps. No scripts, shell commands or
          external calls.
        </>
      }
      aside={
        <>
          <Card>
            <h2 className="text-[13px] font-semibold text-text">Execution model</h2>
            <ul className="mt-1.5 space-y-1 text-[11px] leading-relaxed text-muted">
              <li>Steps run in the order shown.</li>
              <li>Each step is a real pdf-lib operation.</li>
              <li>A failed step stops subsequent steps.</li>
              <li>The source PDF is never overwritten.</li>
              <li>No user-authored expressions or code run.</li>
            </ul>
          </Card>
          <Card className="border-warning/30 bg-warning-soft/40">
            <h2 className="text-[13px] font-semibold text-text">No arbitrary actions</h2>
            <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
              Workflows cannot upload, merge external documents, call APIs or
              touch the filesystem. They only compose approved PDF steps.
            </p>
          </Card>
        </>
      }
    >
      {result ? (
        <>
          <ConversionDownload
            output={{
              name: result.name,
              mimeType: "application/pdf",
              size: result.bytes.byteLength,
              objectUrl: objectUrl ?? undefined,
            }}
            onReset={reset}
            title="Workflow PDF is ready"
          />
          <ConversionSummary
            summary={{
              pages: result.pageCount,
              steps: result.stepResults.map((step) => step.type).join(" → "),
              stepCount: result.stepResults.length,
              bytes: result.bytes.byteLength,
            }}
            title="Workflow result"
          />
          <ConversionWarnings
            warnings={result.warnings.map((message, index) => ({
              code: `workflow-warning-${index}`,
              message,
            }))}
          />
        </>
      ) : null}
      {fileError ? <ConversionErrorPanel error={fileError} /> : null}
      {error ? <ConversionErrorPanel error={error} /> : null}
      {running && progress ? (
        <ConversionProgressPanel progress={progress} onCancel={cancel} />
      ) : null}

      {!file ? (
        <ToolStep
          step={1}
          title="Choose a PDF"
          description="The workflow runs locally with the existing APOS PDF worker processors."
        >
          <ConversionDropzone
            accept=".pdf,application/pdf"
            onFiles={(files) => void addFile(files)}
            disabled={running}
            title="Drop a PDF for the workflow"
            hint="PDF only · browser-local"
            note="Rotate, watermark, number and crop steps execute in this tab."
            icon="Workflow"
            inputLabel="Choose a PDF for the workflow"
          />
        </ToolStep>
      ) : (
        <>
          <Card>
            <div className="flex flex-wrap items-start gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-[8px] border border-border bg-surface-2 text-muted">
                <Icon name="FileText" className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-medium text-text">{file.name}</p>
                <p className="mt-0.5 text-[11.5px] text-muted">
                  {formatBytes(file.size)} · {steps.length} step(s)
                </p>
              </div>
              <button
                type="button"
                onClick={reset}
                className="text-[11.5px] font-medium text-accent hover:underline"
              >
                Replace
              </button>
            </div>
          </Card>
          <ToolStep
            step={2}
            title="Build the workflow"
            description="Add steps and configure each one. The order below is the execution order."
          >
            <div className="flex flex-wrap gap-1.5">
              {[
                ["rotate", "Rotate"],
                ["watermark", "Watermark"],
                ["page-numbers", "Page numbers"],
                ["crop", "Crop margins"],
              ].map(([type, label]) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => addStep(type as WorkflowStep["type"])}
                  disabled={running || steps.length >= WORKFLOW_LIMITS.maxSteps}
                  className={buttonClasses("secondary", "sm")}
                >
                  <Icon name="Plus" className="size-3.5" />
                  {label}
                </button>
              ))}
            </div>
            {steps.length === 0 ? (
              <p className="mt-3 text-[11.5px] text-muted">
                No steps yet. Add at least one.
              </p>
            ) : (
              <ol className="mt-3 space-y-2">
                {steps.map((step, index) => (
                  <li
                    key={step.id}
                    className="rounded-[8px] border border-border bg-surface-2 p-2.5"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="neutral">{index + 1}</Badge>
                      <span className="text-[12px] font-medium capitalize text-text">
                        {step.type.replace("-", " ")}
                      </span>
                      <span className="flex-1" />
                      <button
                        type="button"
                        onClick={() => moveStep(index, -1)}
                        disabled={running || index === 0}
                        className={buttonClasses("ghost", "sm", "size-7 p-0")}
                        aria-label="Move step up"
                      >
                        <Icon name="ArrowUp" className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveStep(index, 1)}
                        disabled={running || index === steps.length - 1}
                        className={buttonClasses("ghost", "sm", "size-7 p-0")}
                        aria-label="Move step down"
                      >
                        <Icon name="ArrowDown" className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeStep(step.id)}
                        disabled={running}
                        className={buttonClasses("ghost", "sm", "h-7 px-2 text-[11px] text-danger")}
                      >
                        Remove
                      </button>
                    </div>
                    <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {step.type === "rotate" ? (
                        <label className="text-[11px] text-muted">
                          Rotation
                          <select
                            value={step.rotation}
                            onChange={(event) =>
                              updateStep(step.id, {
                                rotation: Number(event.target.value) as 90 | 180 | 270,
                              })
                            }
                            disabled={running}
                            className="mt-1 h-8 w-full rounded-[6px] border border-border bg-surface px-1.5 text-[12px] text-text"
                          >
                            <option value={90}>90° clockwise</option>
                            <option value={180}>180°</option>
                            <option value={270}>270° clockwise</option>
                          </select>
                        </label>
                      ) : null}
                      {step.type === "watermark" ? (
                        <>
                          <label className="text-[11px] text-muted">
                            Watermark text
                            <input
                              value={step.text}
                              onChange={(event) => updateStep(step.id, { text: event.target.value })}
                              disabled={running}
                              className="mt-1 h-8 w-full rounded-[6px] border border-border bg-surface px-2 text-[12px] text-text"
                            />
                          </label>
                          <label className="text-[11px] text-muted">
                            Opacity
                            <input
                              type="number"
                              min={0.05}
                              max={0.6}
                              step={0.01}
                              value={step.opacity}
                              onChange={(event) =>
                                updateStep(step.id, { opacity: Number(event.target.value) })
                              }
                              disabled={running}
                              className="mt-1 h-8 w-full rounded-[6px] border border-border bg-surface px-2 text-[12px] text-text"
                            />
                          </label>
                        </>
                      ) : null}
                      {step.type === "page-numbers" ? (
                        <>
                          <label className="text-[11px] text-muted">
                            Position
                            <select
                              value={step.position}
                              onChange={(event) =>
                                updateStep(step.id, {
                                  position: event.target.value as
                                    | "bottom-center"
                                    | "bottom-right"
                                    | "top-center",
                                })
                              }
                              disabled={running}
                              className="mt-1 h-8 w-full rounded-[6px] border border-border bg-surface px-1.5 text-[12px] text-text"
                            >
                              <option value="bottom-center">Bottom center</option>
                              <option value="bottom-right">Bottom right</option>
                              <option value="top-center">Top center</option>
                            </select>
                          </label>
                          <label className="text-[11px] text-muted">
                            Start number
                            <input
                              type="number"
                              min={1}
                              value={step.startNumber}
                              onChange={(event) =>
                                updateStep(step.id, { startNumber: Number(event.target.value) })
                              }
                              disabled={running}
                              className="mt-1 h-8 w-full rounded-[6px] border border-border bg-surface px-2 text-[12px] text-text"
                            />
                          </label>
                        </>
                      ) : null}
                      {step.type === "crop" ? (
                        <>
                          {(["top", "bottom", "left", "right"] as const).map((side) => (
                            <label key={side} className="text-[11px] capitalize text-muted">
                              {side} margin (pt)
                              <input
                                type="number"
                                min={0}
                                value={step[side]}
                                onChange={(event) =>
                                  updateStep(step.id, { [side]: Number(event.target.value) } as Partial<WorkflowStep>)
                                }
                                disabled={running}
                                className="mt-1 h-8 w-full rounded-[6px] border border-border bg-surface px-2 text-[12px] text-text"
                              />
                            </label>
                          ))}
                        </>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ol>
            )}
            <ConversionNote>
              {steps.length === 0
                ? "Add a step before running."
                : "The output is validated by reopening it with pdf-lib after the last step."}
            </ConversionNote>
          </ToolStep>
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[13px] font-medium text-text">Run workflow</p>
                <p className="mt-0.5 text-[11.5px] text-muted">
                  {steps.length} step(s) · browser-local · source unchanged
                </p>
              </div>
              <button
                type="button"
                onClick={() => void run()}
                disabled={running || steps.length === 0}
                className={buttonClasses("primary", "md")}
              >
                <Icon name="Workflow" className="size-4" />
                Run workflow
              </button>
            </div>
          </Card>
        </>
      )}
    </ToolShell>
  );
}
