import { useEffect, useRef, useState } from "react";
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
  diagnosePdf,
  repairPdfDoctor,
  type DoctorFinding,
  type DoctorRepairKind,
  type DoctorReport,
} from "@/core/doctor/doctor";

interface RepairOutcome {
  bytes: Uint8Array;
  applied: string[];
  report: DoctorReport;
  url: string;
  name: string;
}

const _SEVERITY_STYLE: Record<DoctorFinding["severity"], string> = {
  critical: "bg-danger-soft text-danger",
  warning: "bg-warning-soft text-warning",
  info: "bg-muted/40 text-muted",
};

const _VERDICT_STYLE: Record<DoctorReport["verdict"], string> = {
  healthy: "border-success/30 bg-success-soft/40 text-success",
  issues: "border-warning/30 bg-warning-soft/40 text-warning",
  damaged: "border-danger/30 bg-danger-soft/40 text-danger",
};

const _VERDICT_LABEL: Record<DoctorReport["verdict"], string> = {
  healthy: "Healthy",
  issues: "Needs attention",
  damaged: "Damaged",
};

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[10px] border border-line bg-surface/60 px-3 py-2">
      <p className="text-[11px] font-medium uppercase tracking-wide text-faint">
        {label}
      </p>
      <p className="mt-0.5 text-[13.5px] font-semibold text-text">{value}</p>
    </div>
  );
}

export function DocumentDoctorTool() {
  const [file, setFile] = useState<File | null>(null);
  const [report, setReport] = useState<DoctorReport | null>(null);
  const [diagnosing, setDiagnosing] = useState(false);
  const [error, setError] = useState<ConversionError | null>(null);
  const [selectedRepairs, setSelectedRepairs] = useState<
    Record<DoctorRepairKind, boolean>
  >({ rebuild: false, "auto-actions": false, metadata: false });
  const [repairing, setRepairing] = useState(false);
  const [repairError, setRepairError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<RepairOutcome | null>(null);
  const urlRef = useRef<string | null>(null);

  useEffect(
    () => () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    },
    [],
  );

  const clearUrl = () => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
  };

  const reset = () => {
    clearUrl();
    setFile(null);
    setReport(null);
    setError(null);
    setRepairError(null);
    setOutcome(null);
    setDiagnosing(false);
    setRepairing(false);
  };

  const runDiagnosis = async (target: File) => {
    setError(null);
    setOutcome(null);
    setRepairError(null);
    setDiagnosing(true);
    try {
      const bytes = new Uint8Array(await target.arrayBuffer());
      const next = await diagnosePdf(target.name, bytes);
      setReport(next);
      const repairs: Record<DoctorRepairKind, boolean> = {
        rebuild: false,
        "auto-actions": false,
        metadata: false,
      };
      for (const finding of next.findings) {
        if (finding.repair && !next.stats.encrypted) repairs[finding.repair] = true;
      }
      setSelectedRepairs(repairs);
    } catch (cause) {
      setError(toConversionError(cause));
    } finally {
      setDiagnosing(false);
    }
  };

  const runRepair = async () => {
    if (!file || !report) return;
    setRepairing(true);
    setRepairError(null);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const result = await repairPdfDoctor(bytes, {
        rebuildStructure: selectedRepairs.rebuild,
        removeAutoActions: selectedRepairs["auto-actions"],
        stripMetadata: selectedRepairs.metadata,
      });
      const after = await diagnosePdf(file.name, result.bytes);
      clearUrl();
      const blob = new Blob([result.bytes as BlobPart], {
        type: "application/pdf",
      });
      const url = URL.createObjectURL(blob);
      urlRef.current = url;
      const base = file.name.replace(/\.pdf$/i, "");
      setOutcome({
        bytes: result.bytes,
        applied: result.applied,
        report: after,
        url,
        name: `${base}-doctored.pdf`,
      });
    } catch (cause) {
      setRepairError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setRepairing(false);
    }
  };

  const repairableFindings = report
    ? report.findings.filter((finding) => finding.repair !== null)
    : [];
  const repairsDisabled = report?.stats.encrypted ?? false;

  return (
    <ToolShell
      title="Document Doctor"
      description="Diagnose a PDF's health before it bites: structure damage, unembedded fonts, oversized images, auto-run scripts and privacy leaks - then apply targeted repairs. The doctor reports what it finds and never invents missing content."
      icon="Stethoscope"
      mode="browser"
      aside={
        <>
          <Card>
            <h2 className="text-[14px] font-semibold text-text">
              What the doctor checks
            </h2>
            <ul className="mt-1.5 space-y-1 text-[12px] leading-relaxed text-muted">
              <li>File structure: header, EOF marker, xref pointer, object balance.</li>
              <li>Unembedded fonts that can shift layout on other machines.</li>
              <li>Images over 20 megapixels that slow viewers down.</li>
              <li>Auto-run JavaScript and Launch actions (security).</li>
              <li>XFA forms, encrypted files, embedded attachments.</li>
              <li>Metadata that leaks author and tool history.</li>
            </ul>
          </Card>
          <Card className="border-warning/30 bg-warning-soft/40">
            <h2 className="text-[14px] font-semibold text-text">
              Honest limits
            </h2>
            <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
              Encrypted PDFs are diagnosed but refused for repair - rewriting
              encrypted content would corrupt the file. The doctor cannot embed
              missing fonts or reconstruct destroyed objects; it says so instead
              of producing a fake fix. Everything runs in this browser tab.
            </p>
          </Card>
        </>
      }
    >
      {error ? <ConversionErrorPanel error={error} /> : null}

      {!file ? (
        <ToolStep
          step={1}
          title="Choose a PDF to examine"
          description="The doctor reads the raw bytes and the document structure locally, then produces a scored health report."
        >
          <ConversionDropzone
            accept=".pdf,application/pdf"
            onFiles={(files) => {
              const next = files[0];
              if (!next) return;
              clearUrl();
              setFile(next);
              setReport(null);
              setOutcome(null);
              setError(null);
              void runDiagnosis(next);
            }}
            disabled={diagnosing}
            title="Drop a PDF for diagnosis"
            hint="PDF only · processed in this browser tab"
            note="The file never leaves your browser. Diagnosis is read-only; repairs produce a new download."
            icon="Stethoscope"
            inputLabel="Choose a PDF"
          />
        </ToolStep>
      ) : (
        <>
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-[14px] font-medium text-text">
                  {file.name}
                </p>
                <p className="mt-0.5 text-[12px] text-muted">
                  {(file.size / 1024).toFixed(1)} KB
                  {report?.pdfVersion ? ` · PDF ${report.pdfVersion}` : ""}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void runDiagnosis(file)}
                  disabled={diagnosing || repairing}
                  className={buttonClasses("secondary", "sm")}
                >
                  <Icon name="RefreshCw" className={diagnosing ? "size-4 animate-spin" : "size-4"} />
                  Re-run diagnosis
                </button>
                <button
                  type="button"
                  onClick={reset}
                  className={buttonClasses("secondary", "sm")}
                >
                  Replace file
                </button>
              </div>
            </div>
          </Card>

          {diagnosing ? (
            <Card>
              <p className="flex items-center gap-2 text-[13.5px] text-muted">
                <Icon name="LoaderCircle" className="size-4 animate-spin" />
                Examining bytes and document structure...
              </p>
            </Card>
          ) : null}

          {report && !diagnosing ? (
            <>
              <Card className={`border ${_VERDICT_STYLE[report.verdict]}`}>
                <div className="flex items-center gap-4">
                  <p className="text-[35px] font-bold leading-none">
                    {report.score}
                  </p>
                  <div>
                    <p className="text-[14px] font-semibold">
                      {_VERDICT_LABEL[report.verdict]}
                    </p>
                    <p className="mt-0.5 text-[12px] opacity-80">
                      {report.findings.length === 0
                        ? "No issues found at byte or structure level."
                        : `${report.findings.filter((f) => f.severity === "critical").length} critical · ${report.findings.filter((f) => f.severity === "warning").length} warnings · ${report.findings.filter((f) => f.severity === "info").length} informational`}
                    </p>
                  </div>
                </div>
              </Card>

              <Card>
                <h2 className="text-[14px] font-semibold text-text">
                  Document facts
                </h2>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <StatTile label="Pages" value={String(report.stats.pageCount)} />
                  <StatTile
                    label="Page sizes"
                    value={
                      report.stats.uniquePageSizes.length <= 1
                        ? report.stats.uniquePageSizes[0] ?? "-"
                        : `${report.stats.uniquePageSizes.length} mixed`
                    }
                  />
                  <StatTile label="Fonts" value={String(report.stats.fontCount)} />
                  <StatTile
                    label="Unembedded"
                    value={String(report.stats.unembeddedFonts.length > 0 ? report.stats.unembeddedFonts.length : 0)}
                  />
                  <StatTile label="Images" value={String(report.stats.imageCount)} />
                  <StatTile
                    label="Oversized"
                    value={String(report.stats.oversizedImages)}
                  />
                  <StatTile
                    label="Form fields"
                    value={String(report.stats.formFieldCount)}
                  />
                  <StatTile
                    label="Incremental updates"
                    value={String(report.stats.incrementalUpdates)}
                  />
                </div>
              </Card>

              <Card>
                <h2 className="text-[14px] font-semibold text-text">
                  Findings
                </h2>
                {report.findings.length === 0 ? (
                  <p className="mt-2 flex items-center gap-2 text-[13px] text-success">
                    <Icon name="Check" className="size-4" />
                    Clean bill of health - no repair needed.
                  </p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {report.findings.map((finding) => (
                      <li
                        key={finding.id}
                        className="flex gap-3 rounded-[10px] border border-line bg-surface/60 p-3"
                      >
                        <span
                          className={`mt-0.5 h-fit rounded-full px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-wide ${_SEVERITY_STYLE[finding.severity]}`}
                        >
                          {finding.severity}
                        </span>
                        <div className="min-w-0">
                          <p className="text-[13.5px] font-medium text-text">
                            {finding.title}
                          </p>
                          <p className="mt-0.5 text-[12px] leading-relaxed text-muted">
                            {finding.detail}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>

              {repairableFindings.length > 0 ? (
                <Card>
                  <h2 className="text-[14px] font-semibold text-text">
                    Targeted repairs
                  </h2>
                  {repairsDisabled ? (
                    <p className="mt-2 text-[12.5px] leading-relaxed text-warning">
                      This file is encrypted. Repairs are refused because
                      rewriting encrypted content produces a corrupt file.
                      Remove security with the password first, then re-run the
                      doctor.
                    </p>
                  ) : (
                    <>
                      <div className="mt-2 space-y-1.5">
                        {(
                          [
                            {
                              kind: "rebuild" as const,
                              label: "Rebuild file structure",
                              hint: "Fresh cross-reference table, object streams and trailer; fixes header/EOF/xref damage.",
                            },
                            {
                              kind: "auto-actions" as const,
                              label: "Remove auto-run scripts",
                              hint: "Deletes JavaScript, Launch and SubmitForm auto actions. Hyperlinks are preserved.",
                            },
                            {
                              kind: "metadata" as const,
                              label: "Strip metadata",
                              hint: "Clears author/producer info fields and the XMP metadata stream.",
                            },
                          ] as const
                        ).map((option) => (
                          <label
                            key={option.kind}
                            className="flex cursor-pointer items-start gap-2.5 rounded-[8px] px-2 py-1.5 hover:bg-surface/70"
                          >
                            <input
                              type="checkbox"
                              checked={selectedRepairs[option.kind]}
                              onChange={(event) =>
                                setSelectedRepairs((current) => ({
                                  ...current,
                                  [option.kind]: event.target.checked,
                                }))
                              }
                              className="mt-0.5 size-3.5 accent-[currentColor]"
                            />
                            <span>
                              <span className="block text-[13px] font-medium text-text">
                                {option.label}
                              </span>
                              <span className="block text-[11.5px] text-muted">
                                {option.hint}
                              </span>
                            </span>
                          </label>
                        ))}
                      </div>
                      <div className="mt-3 flex items-center justify-between gap-2">
                        <p className="text-[11.5px] leading-relaxed text-faint">
                          The source file is never modified. The repaired copy
                          is re-diagnosed before download so you can see the
                          real effect.
                        </p>
                        <button
                          type="button"
                          onClick={() => void runRepair()}
                          disabled={repairing}
                          className={buttonClasses("primary", "md")}
                        >
                          <Icon name="Stethoscope" className="size-4" />
                          {repairing ? "Repairing..." : "Repair & re-check"}
                        </button>
                      </div>
                    </>
                  )}
                  {repairError ? (
                    <p className="mt-2 text-[12.5px] text-danger">
                      {repairError}
                    </p>
                  ) : null}
                </Card>
              ) : null}

              <ConversionNote>
                The health score deducts 25 points per critical finding and 8
                per warning. It measures structural and security health - not
                visual quality.
              </ConversionNote>
            </>
          ) : null}

          {outcome ? (
            <Card className="border-success/30 bg-success-soft/30">
              <h2 className="text-[14px] font-semibold text-text">
                Repair complete - re-diagnosed copy
              </h2>
              <ul className="mt-1.5 space-y-1 text-[12.5px] leading-relaxed text-muted">
                {outcome.applied.map((line) => (
                  <li key={line} className="flex gap-1.5">
                    <Icon name="Check" className="mt-0.5 size-3.5 shrink-0 text-success" />
                    {line}
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-[12.5px] text-muted">
                Health score:{" "}
                <span className="font-semibold text-text">{report?.score}</span>{" "}
                before →{" "}
                <span className="font-semibold text-text">
                  {outcome.report.score}
                </span>{" "}
                after
                {outcome.report.findings.length > 0
                  ? ` · ${outcome.report.findings.length} finding(s) remain (see report above for details)`
                  : " · no findings remain"}
              </p>
              <a
                href={outcome.url}
                download={outcome.name}
                className={`${buttonClasses("primary", "md")} mt-3 inline-flex`}
              >
                <Icon name="Download" className="size-4" />
                Download {outcome.name}
              </a>
            </Card>
          ) : null}
        </>
      )}
    </ToolShell>
  );
}
