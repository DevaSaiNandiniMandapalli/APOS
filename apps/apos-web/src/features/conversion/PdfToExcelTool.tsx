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

const EXCEL_OPTIONS: OfficeOption[] = [
  {
    value: "tables",
    title: "Detect tables",
    description:
      "Cluster page text into spreadsheet cells by position; numbers become real numeric cells.",
  },
];

export function PdfToExcelTool() {
  const { files, addFiles, remove, clear, loading, error: fileError } =
    useOfficeFiles();
  const { capabilities } = useConversionCapabilities();
  const { run, cancel, reset, running, progress, result, error } =
    useOfficeConversion();

  const capability = capabilities?.engines.find(
    (item) => item.id === "pdf-to-excel",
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
      "pdf-to-excel",
      files.map((item) => item.file),
      {},
      serviceReady,
    );
  };

  return (
    <ToolShell
      title="PDF to Excel"
      description="Extract tables and text from PDFs into real spreadsheet cells, one worksheet per page."
      icon="Table2"
      mode="hybrid"
      status="available"
    >
      {result ? (
        <>
          <ConversionDownload
            output={officeResultToOutput(result)}
            onReset={handleReset}
            title="Excel workbook is ready"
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
            toolTitle="PDF to Excel"
            landingTitle="PDF to XLSX Converter"
            landingHint="Turn the tables and text in your PDF into an editable Excel workbook."
            files={files}
            onFiles={(incoming) => void addFiles(incoming)}
            onRemove={remove}
            onClear={handleReset}
            loading={loading}
            running={running}
            options={EXCEL_OPTIONS}
            optionValue="tables"
            onOptionChange={() => undefined}
            actionLabel="Convert to EXCEL"
            onAction={() => void handleConvert()}
            footerNote="Runs in your browser when possible - files are never stored on a server."
          />
        </>
      )}
    </ToolShell>
  );
}
