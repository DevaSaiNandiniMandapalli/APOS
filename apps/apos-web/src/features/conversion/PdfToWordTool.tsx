import { useState } from "react";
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

type WordMode = "no-ocr" | "ocr";

const WORD_OPTIONS: OfficeOption[] = [
  {
    value: "no-ocr",
    title: "No OCR",
    description: "Convert PDFs with selectable text into editable Word files.",
  },
  {
    value: "ocr",
    title: "OCR",
    badge: "Beta",
    description:
      "Convert scanned PDFs with non-selectable text into editable Word files.",
  },
];

export function PdfToWordTool() {
  const { files, addFiles, remove, clear, loading, error: fileError } =
    useOfficeFiles();
  const [mode, setMode] = useState<WordMode>("no-ocr");
  const { capabilities } = useConversionCapabilities();
  const { run, cancel, reset, running, progress, result, error } =
    useOfficeConversion();

  const capability = capabilities?.engines.find(
    (item) => item.id === "pdf-to-word",
  );
  // The service never handles OCR mode; the browser engine owns it.
  const serviceReady = Boolean(capability?.available) && mode === "no-ocr";
  const canRun = files.length > 0 && !running && !loading;

  const handleReset = () => {
    clear();
    reset();
  };
  const handleConvert = async () => {
    if (!canRun) return;
    await run(
      "pdf-to-word",
      files.map((item) => item.file),
      { mode: mode === "ocr" ? "ocr" : "flow" },
      serviceReady,
    );
  };

  return (
    <ToolShell
      title="PDF to Word"
      description="Convert your PDF to editable Word documents - selectable text or scanned pages via local OCR."
      icon="FileType2"
      mode="hybrid"
      status="available"
    >
      {result ? (
        <>
          <ConversionDownload
            output={officeResultToOutput(result)}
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

          <OfficeToolLayout
            toolTitle="PDF to Word"
            landingTitle="PDF to WORD Converter"
            landingHint="Convert PDFs with selectable text - or scanned pages - into editable Word documents."
            files={files}
            onFiles={(incoming) => void addFiles(incoming)}
            onRemove={remove}
            onClear={handleReset}
            loading={loading}
            running={running}
            options={WORD_OPTIONS}
            optionValue={mode}
            onOptionChange={(value) => setMode(value as WordMode)}
            actionLabel="Convert to WORD"
            onAction={() => void handleConvert()}
            footerNote="Runs in your browser when possible - files are never stored on a server."
          />
        </>
      )}
    </ToolShell>
  );
}
