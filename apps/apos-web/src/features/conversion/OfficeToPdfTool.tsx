import { useState } from "react";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { Badge } from "@/components/ui/Badge";
import { buttonClasses } from "@/components/ui/Button";
import { ToolShell, ToolStep } from "@/components/processing/ToolShell";
import { ConversionDropzone } from "@/components/conversion/ConversionDropzone";
import { ConversionDownload } from "@/components/conversion/ConversionDownload";
import { ConversionErrorPanel } from "@/components/conversion/ConversionError";
import { ConversionPrivacyDisclosure } from "@/components/conversion/ConversionPrivacyDisclosure";
import { ConversionProgressPanel } from "@/components/conversion/ConversionProgress";
import { ConversionSummary } from "@/components/conversion/ConversionSummary";
import { ConversionWarnings } from "@/components/conversion/ConversionWarnings";
import { ConversionError, toConversionError } from "@/core/conversion/conversion-errors";
import { CONVERSION_LIMITS } from "@/core/conversion/conversion-limits";
import { useConversionCapabilities, useServerConversion } from "@/core/conversion/useConversion";
import { formatBytes } from "@/core/engine/processing-limits";
import { localResultToOutput } from "./server-output";

const OFFICE_EXTENSIONS = [
  "doc",
  "docx",
  "xls",
  "xlsx",
  "ppt",
  "pptx",
  "odt",
  "ods",
  "odp",
];

function extensionOf(name: string): string {
  return name.split(".").pop()?.toLowerCase() ?? "";
}

async function validateOfficeFile(file: File): Promise<void> {
  const extension = extensionOf(file.name);
  if (!OFFICE_EXTENSIONS.includes(extension)) {
    throw new ConversionError(
      "unsupported-format",
      "Choose a DOC, DOCX, XLS, XLSX, PPT, PPTX, ODT, ODS or ODP file.",
    );
  }
  if (file.size === 0) {
    throw new ConversionError("empty-file", "This Office file is empty.");
  }
  if (file.size > CONVERSION_LIMITS.localServiceMaxBytes) {
    throw new ConversionError(
      "file-too-large",
      "This Office file is larger than the 50 MB conversion limit.",
    );
  }
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const isZip = head[0] === 0x50 && head[1] === 0x4b && head[2] === 0x03 && head[3] === 0x04;
  const ole = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
  const isOle = ole.every((value, index) => head[index] === value);
  if (!isZip && !isOle) {
    throw new ConversionError(
      "invalid-signature",
      "This file does not contain a valid Office document signature.",
    );
  }
}

export function OfficeToPdfTool() {
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<ConversionError | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const {
    capabilities,
    error: capabilityError,
    loading: capabilityLoading,
    refresh,
  } = useConversionCapabilities();
  const { run, cancel, reset, running, progress, result, error } =
    useServerConversion();

  const office = capabilities?.office;
  const available = Boolean(office?.available);
  const canRun = Boolean(file) && acknowledged && available && !running;

  const handleFiles = async (incoming: File[]) => {
    const next = incoming[0];
    if (!next) return;
    setFileError(null);
    reset();
    setAcknowledged(false);
    try {
      await validateOfficeFile(next);
      setFile(next);
    } catch (cause) {
      setFile(null);
      setFileError(toConversionError(cause));
    }
  };

  const handleReset = () => {
    setFile(null);
    setFileError(null);
    setAcknowledged(false);
    reset();
  };

  const handleConvert = async () => {
    if (!file || !canRun) return;
    await run("office-to-pdf", file, {});
  };

  return (
    <ToolShell
      title="Office to PDF"
      description="Convert Word, Excel, PowerPoint and OpenDocument files through a conditional headless LibreOffice adapter."
      icon="FileType2"
      status="conditional"
      mode="local-service"
      limits={
        <>
          Requires a locally installed LibreOffice and an explicitly enabled
          adapter. Up to {formatBytes(CONVERSION_LIMITS.localServiceMaxBytes)} per
          file.
        </>
      }
      aside={
        <>
          <Card>
            <h2 className="text-[14px] font-semibold text-text">
              Why this is conditional
            </h2>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">
              APOS does not bundle LibreOffice and does not send Office documents
              to an online converter. The local adapter is disabled until the
              runtime is installed, reviewed and tested.
            </p>
            <p className="mt-2 text-[12px] leading-relaxed text-muted">
              Activation requires:
            </p>
            <ol className="mt-1 list-decimal space-y-1 pl-4 text-[12px] leading-relaxed text-muted">
              <li>Install LibreOffice locally.</li>
              <li>Review MPL-2.0 and deployment implications.</li>
              <li>Set <code className="font-mono">APOS_ENABLE_LIBREOFFICE=1</code>.</li>
              <li>Pass real DOCX, XLSX and PPTX conversion tests.</li>
            </ol>
          </Card>
          <Card>
            <h2 className="text-[14px] font-semibold text-text">Engine status</h2>
            {capabilityLoading ? (
              <p className="mt-1.5 text-[12.5px] text-muted">
                Checking the local service…
              </p>
            ) : (
              <>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <Badge tone={available ? "success" : "warning"}>
                    {available ? "Available" : "Conditional"}
                  </Badge>
                  <Badge tone="neutral">
                    {office?.detected ? "LibreOffice detected" : "Not detected"}
                  </Badge>
                </div>
                <p className="mt-2 text-[12px] leading-relaxed text-muted">
                  {capabilityError?.message ??
                    office?.reason ??
                    "The local service did not report an Office engine."}
                </p>
                <button
                  type="button"
                  onClick={() => void refresh()}
                  className={buttonClasses("secondary", "sm", "mt-2")}
                >
                  <Icon name="RefreshCw" className="size-3.5" />
                  Recheck capability
                </button>
              </>
            )}
          </Card>
        </>
      }
    >
      {result ? (
        <>
          <ConversionDownload
            output={localResultToOutput(result)}
            onReset={handleReset}
            title="Office PDF is ready"
          />
          <ConversionSummary summary={result.summary as Record<string, unknown>} />
          <ConversionWarnings warnings={result.warnings} />
        </>
      ) : (
        <>
          {fileError ? <ConversionErrorPanel error={fileError} /> : null}
          {error ? <ConversionErrorPanel error={error} /> : null}
          {running && progress ? (
            <ConversionProgressPanel progress={progress} onCancel={cancel} />
          ) : null}

          <ToolStep
            step={1}
            title="Choose an Office document"
            description="The file signature is checked locally. The file is uploaded only if the adapter is enabled and you start the conversion."
          >
            {!file ? (
              <ConversionDropzone
                accept=".doc,.docx,.xls,.xlsx,.ppt,.pptx,.odt,.ods,.odp"
                onFiles={(files) => void handleFiles(files)}
                disabled={running}
                title="Drop an Office document"
                hint="DOC, DOCX, XLS, XLSX, PPT, PPTX, ODT, ODS or ODP"
                note="Conditional · local service only · no online converter"
                icon="FileType2"
                inputLabel="Choose an Office document"
              />
            ) : (
              <div className="flex flex-wrap items-center gap-3 rounded-[9px] border border-border bg-surface-2 px-3 py-2.5">
                <Icon name="FileText" className="size-4 text-muted" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-medium text-text">
                    {file.name}
                  </p>
                  <p className="text-[12px] text-faint">
                    {formatBytes(file.size)} ·{" "}
                    {extensionOf(file.name).toUpperCase()}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleReset}
                  disabled={running}
                  className={buttonClasses("ghost", "sm")}
                >
                  Replace
                </button>
              </div>
            )}
          </ToolStep>

          {file ? (
            <>
              {available ? (
                <ConversionPrivacyDisclosure
                  mode="local-service"
                  acknowledged={acknowledged}
                  onAcknowledgedChange={setAcknowledged}
                />
              ) : (
                <Card className="border-warning/30 bg-warning-soft/40">
                  <div className="flex items-start gap-2.5">
                    <Icon
                      name="AlertTriangle"
                      className="mt-0.5 size-4 shrink-0 text-warning"
                    />
                    <div>
                      <h2 className="text-[14px] font-semibold text-text">
                        Conversion not available
                      </h2>
                      <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
                        {office?.reason ??
                          "LibreOffice is not installed or the adapter is not enabled. APOS will not pretend to convert this file."}
                      </p>
                    </div>
                  </div>
                </Card>
              )}

              <Card>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[14px] font-medium text-text">
                      Convert with local LibreOffice
                    </p>
                    <p className="mt-0.5 text-[12.5px] text-muted">
                      {available
                        ? "The upload starts only after you confirm the local-service disclosure."
                        : "Disabled until the LibreOffice prerequisite and tests are complete."}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleConvert()}
                    disabled={!canRun}
                    className={buttonClasses("primary", "md")}
                    title={
                      available
                        ? "Convert using the local LibreOffice adapter"
                        : "LibreOffice is not enabled"
                    }
                  >
                    <Icon name="FileText" className="size-4" />
                    {available ? "Convert to PDF" : "LibreOffice required"}
                  </button>
                </div>
              </Card>
            </>
          ) : null}
        </>
      )}
    </ToolShell>
  );
}
