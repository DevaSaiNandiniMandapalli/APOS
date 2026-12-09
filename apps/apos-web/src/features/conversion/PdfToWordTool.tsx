import { useState } from "react";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { buttonClasses } from "@/components/ui/Button";
import { ToolShell } from "@/components/processing/ToolShell";
import { ConversionDownload } from "@/components/conversion/ConversionDownload";
import { ConversionErrorPanel } from "@/components/conversion/ConversionError";
import {
  ConversionNote,
  OptionField,
  SegmentedOptions,
} from "@/components/conversion/ConversionOptions";
import { ConversionProgressPanel } from "@/components/conversion/ConversionProgress";
import { ConversionSummary } from "@/components/conversion/ConversionSummary";
import { ConversionWarnings } from "@/components/conversion/ConversionWarnings";
import { CONVERSION_LIMITS } from "@/core/conversion/conversion-limits";
import { useConversionCapabilities, useServerConversion } from "@/core/conversion/useConversion";
import { formatBytes } from "@/core/engine/processing-limits";
import { ServerPdfFileStep } from "./ServerPdfFileStep";
import { localResultToOutput } from "./server-output";
import { useServerPdfFile } from "./useServerPdfFile";

type WordMode = "flow" | "pages";

export function PdfToWordTool() {
  const { selected, addFiles, clear, loading, error: fileError } =
    useServerPdfFile();
  const [mode, setMode] = useState<WordMode>("flow");
  const {
    capabilities,
    loading: capabilityLoading,
    refresh,
  } = useConversionCapabilities();
  const { run, cancel, reset, running, progress, result, error } =
    useServerConversion();

  const capability = capabilities?.engines.find(
    (item) => item.id === "pdf-to-word",
  );
  const serviceReady = Boolean(capability?.available);
  const canRun =
    Boolean(selected) && !running && serviceReady && !loading;

  const handleFiles = (files: File[]) => {
    reset();
    void addFiles(files);
  };
  const handleReset = () => {
    clear();
    reset();
  };
  const handleConvert = async () => {
    if (!selected || !canRun) return;
    await run("pdf-to-word", selected.file, { mode });
  };

  return (
    <ToolShell
      title="PDF to Word"
      description="Reconstruct selectable text, tables and embedded images as a genuinely editable DOCX."
      icon="FileType2"
      mode="local-service"
      limits={
        <>
          Up to {formatBytes(CONVERSION_LIMITS.localServiceMaxBytes)} and{" "}
          {CONVERSION_LIMITS.localServiceMaxPages} pages. The output is editable
          DOCX; it is not a page screenshot.
        </>
      }
    >
      {result ? (
        <>
          <ConversionDownload
            output={localResultToOutput(result)}
            onReset={handleReset}
            title="Editable Word document is ready"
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

          <ServerPdfFileStep
            selected={selected}
            onFiles={handleFiles}
            onClear={handleReset}
            loading={loading}
            disabled={running}
          />

          {selected ? (
            <>
              <Card>
                <OptionField
                  label="Word reconstruction mode"
                  hint="Both modes produce editable DOCX; neither claims exact PDF layout."
                >
                  <SegmentedOptions
                    label="Word reconstruction mode"
                    value={mode}
                    onChange={setMode}
                    options={[
                      {
                        value: "flow",
                        label: "Editable document",
                        hint: "Continuous flow",
                      },
                      {
                        value: "pages",
                        label: "Page-preserving",
                        hint: "Page breaks per source page",
                      },
                    ]}
                  />
                </OptionField>
                <div className="mt-3">
                  <ConversionNote>
                    {mode === "flow"
                      ? "Text, headings and tables are reconstructed in reading order. Page boundaries may shift as Word reflows the content."
                      : "Each source page starts a new Word section with the source page size. Text remains editable and is not pinned to absolute coordinates."}
                  </ConversionNote>
                </div>
              </Card>

              {capabilityLoading ? null : serviceReady ? null : (
                <Card>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[13px] text-muted">
                      The conversion service is temporarily unavailable. Please
                      try again in a few minutes.
                    </p>
                    <button
                      type="button"
                      onClick={() => void refresh()}
                      className={buttonClasses("secondary", "sm")}
                    >
                      <Icon name="RefreshCw" className="size-3.5" />
                      Check again
                    </button>
                  </div>
                </Card>
              )}

              <Card>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[14px] font-medium text-text">
                      Convert this PDF to editable Word
                    </p>
                    <p className="mt-0.5 text-[12.5px] text-muted">
                      Uploaded over an encrypted connection, then deleted after
                      processing.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleConvert()}
                    disabled={!canRun}
                    className={buttonClasses("primary", "md")}
                  >
                    <Icon name="FileType2" className="size-4" />
                    Convert to Word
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
