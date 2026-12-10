import { ToolShell } from "@/components/processing/ToolShell";
import { ConversionDownload } from "@/components/conversion/ConversionDownload";
import { ConversionErrorPanel } from "@/components/conversion/ConversionError";
import { ConversionProgressPanel } from "@/components/conversion/ConversionProgress";
import { ConversionSummary } from "@/components/conversion/ConversionSummary";
import { ConversionWarnings } from "@/components/conversion/ConversionWarnings";
import { useConversionCapabilities, useOfficeConversion } from "@/core/conversion/useConversion";
import { OfficeToolLayout, type OfficeOption } from "./OfficeToolLayout";
import { officeResultToOutput } from "./server-output";
import { useOfficeFiles } from "./useOfficeFiles";

const PPT_OPTIONS: OfficeOption[] = [
  {
    value: "one-per-page",
    title: "One slide per page",
    description:
      "Each PDF page becomes an editable slide with its text in an editable text box.",
  },
];

export function PdfToPowerPointTool() {
  const { files, addFiles, remove, clear, loading, error: fileError } =
    useOfficeFiles();
  const { capabilities } = useConversionCapabilities();
  const { run, cancel, reset, running, progress, result, error } =
    useOfficeConversion();

  const capability = capabilities?.engines.find(
    (item) => item.id === "pdf-to-powerpoint",
  );
  const serviceReady = Boolean(capability?.available);
  const canRun = files.length > 0 && !running && !loading;

  const handleReset = () => {
    clear();
    reset();
  };
  const handleConvert = async () => {
    if (!canRun) return;
    await run(
      "pdf-to-powerpoint",
      files.map((item) => item.file),
      { mode: "editable" },
      serviceReady,
    );
  };

  return (
    <ToolShell
      title="PDF to PowerPoint"
      description="Create one editable PowerPoint slide per PDF page with the page text in editable text boxes."
      icon="Presentation"
      mode="hybrid"
      status="available"
    >
      {result ? (
        <>
          <ConversionDownload
            output={officeResultToOutput(result)}
            onReset={handleReset}
            title="PowerPoint presentation is ready"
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

          <OfficeToolLayout
            toolTitle="PDF to PowerPoint"
            landingTitle="PDF to PPTX Converter"
            landingHint="Turn each page of your PDF into an editable PowerPoint slide."
            files={files}
            onFiles={(incoming) => void addFiles(incoming)}
            onRemove={remove}
            onClear={handleReset}
            loading={loading}
            running={running}
            options={PPT_OPTIONS}
            optionValue="one-per-page"
            onOptionChange={() => undefined}
            actionLabel="Convert to POWERPOINT"
            onAction={() => void handleConvert()}
            footerNote="Runs in your browser when possible - files are never stored on a server."
          />
        </>
      )}
    </ToolShell>
  );
}
