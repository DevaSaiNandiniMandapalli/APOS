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
import { getDocument, OPS } from "@/core/pdf/pdfjs";
import {
  buildPrivacyReport,
  findOffPageTextItems,
  scanPageHiddenText,
  type HiddenTextFinding,
  type PrivacyScanReport,
} from "@/core/privacy/privacy";

const _CATEGORY_LABEL: Record<HiddenTextFinding["category"], string> = {
  "invisible-text": "Invisible text (render mode 3)",
  "white-text": "White-on-white text",
  "off-page-text": "Text outside the page",
};

async function scanWithPdfjs(
  bytes: Uint8Array,
  onProgress: (message: string) => void,
): Promise<{ findings: HiddenTextFinding[]; pageCount: number }> {
  const findings: HiddenTextFinding[] = [];
  const doc = await getDocument({ data: bytes.slice() }).promise;
  const pageCount = doc.numPages;
  for (let pageNumber = 1; pageNumber <= pageCount; pageNumber++) {
    onProgress(`Scanning page ${pageNumber} of ${pageCount}...`);
    const page = await doc.getPage(pageNumber);
    const view = page.view;
    // 1. Operator walk: invisible render mode + white fills.
    const operatorList = await page.getOperatorList();
    findings.push(
      ...scanPageHiddenText(
        pageNumber,
        operatorList.fnArray,
        operatorList.argsArray,
        view,
        {
          showText: OPS.showText,
          showSpacedText: OPS.showSpacedText,
          nextLineShowText: OPS.nextLineShowText,
          nextLineSetSpacingShowText: OPS.nextLineSetSpacingShowText,
          setTextRenderingMode: OPS.setTextRenderingMode,
          setFillRGBColor: OPS.setFillRGBColor,
          setFillGray: OPS.setFillGray,
          setFillCMYKColor: OPS.setFillCMYKColor,
        },
      ),
    );
    // 2. Text layer: off-page positions.
    const content = await page.getTextContent();
    const offPage = findOffPageTextItems(
      pageNumber,
      content.items
        .filter((item) => "transform" in item)
        .map((item) => ({ transform: (item as unknown as { transform: number[] }).transform })),
      view,
    );
    if (offPage) findings.push(offPage);
    page.cleanup();
  }
  return { findings, pageCount };
}

export function PrivacyScanTool() {
  const [file, setFile] = useState<File | null>(null);
  const [report, setReport] = useState<PrivacyScanReport | null>(null);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<ConversionError | null>(null);
  const urlRef = useRef<string | null>(null);

  useEffect(
    () => () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    },
    [],
  );

  const reset = () => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
    setFile(null);
    setReport(null);
    setError(null);
    setProgress(null);
  };

  const run = async (target: File) => {
    setError(null);
    setReport(null);
    setRunning(true);
    try {
      const bytes = new Uint8Array(await target.arrayBuffer());
      const { findings, pageCount } = await scanWithPdfjs(bytes, setProgress);
      const next = await buildPrivacyReport(target.name, bytes, findings, pageCount);
      setReport(next);
    } catch (cause) {
      setError(toConversionError(cause));
    } finally {
      setRunning(false);
      setProgress(null);
    }
  };

  const exportJson = () => {
    if (!report) return;
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    urlRef.current = url;
    const link = document.createElement("a");
    link.href = url;
    link.download = `${report.fileName.replace(/\.[^.]+$/, "")}-privacy-report.json`;
    link.click();
  };

  return (
    <ToolShell
      title="Privacy Guardian"
      description="Reveal what a PDF hides before you share it: invisible text, white-on-white text, content parked outside the page, metadata leaks, embedded attachments and auto-run scripts. Nothing is removed - the scan tells you exactly what is there."
      icon="EyeOff"
      mode="browser"
      aside={
        <Card className="border-warning/30 bg-warning-soft/40">
          <h2 className="text-[13px] font-semibold text-text">Scan, not redaction</h2>
          <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
            This tool reveals hidden content; it does not remove it. Use
            Redact PDF to permanently remove findings from a copy. The scan
            is read-only and runs entirely in this browser tab.
          </p>
        </Card>
      }
    >
      {error ? <ConversionErrorPanel error={error} /> : null}

      {!file ? (
        <ToolStep
          step={1}
          title="Choose a PDF to scan"
          description="Every page's operator stream and text layer is examined locally."
        >
          <ConversionDropzone
            accept=".pdf,application/pdf"
            onFiles={(files) => {
              const next = files[0];
              if (!next) return;
              setFile(next);
              void run(next);
            }}
            disabled={running}
            title="Drop a PDF for a privacy scan"
            hint="PDF only · read-only scan"
            note="Finds text that copy/paste or extraction can still recover even when it is invisible on screen."
            icon="EyeOff"
            inputLabel="Choose a PDF"
          />
        </ToolStep>
      ) : (
        <>
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-[13px] font-medium text-text">{file.name}</p>
                <p className="mt-0.5 text-[11px] text-muted">{(file.size / 1024).toFixed(1)} KB</p>
              </div>
              <div className="flex gap-2">
                {report ? (
                  <button type="button" onClick={exportJson} className={buttonClasses("secondary", "sm")}>
                    <Icon name="Download" className="size-4" />
                    Export report
                  </button>
                ) : null}
                <button type="button" onClick={reset} className={buttonClasses("secondary", "sm")}>
                  Replace file
                </button>
              </div>
            </div>
          </Card>

          {running ? (
            <Card>
              <p className="flex items-center gap-2 text-[12.5px] text-muted">
                <Icon name="LoaderCircle" className="size-4 animate-spin" />
                {progress ?? "Scanning..."}
              </p>
            </Card>
          ) : null}

          {report && !running ? (
            <>
              <Card className={`border ${report.score >= 90 ? "border-success/30 bg-success-soft/40" : report.score >= 60 ? "border-warning/30 bg-warning-soft/40" : "border-danger/30 bg-danger-soft/40"}`}>
                <div className="flex items-center gap-4">
                  <p className="text-[34px] font-bold leading-none">{report.score}</p>
                  <div>
                    <p className="text-[13px] font-semibold">Privacy score</p>
                    <p className="mt-0.5 text-[11px] opacity-80">
                      {report.summary.join(" · ")}
                    </p>
                  </div>
                </div>
              </Card>

              <Card>
                <h2 className="text-[13px] font-semibold text-text">Hidden content</h2>
                {report.hiddenText.length === 0 ? (
                  <p className="mt-2 flex items-center gap-2 text-[12px] text-success">
                    <Icon name="Check" className="size-4" />
                    No invisible, white or off-page text found.
                  </p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {report.hiddenText.map((finding, index) => (
                      <li key={`${finding.category}-${finding.page}-${index}`} className="rounded-[10px] border border-line bg-surface/60 p-3">
                        <p className="text-[12.5px] font-medium text-text">
                          Page {finding.page} · {_CATEGORY_LABEL[finding.category]} · {finding.hits} hit(s)
                        </p>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-muted">{finding.detail}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>

              <Card>
                <h2 className="text-[13px] font-semibold text-text">Privacy surface</h2>
                <div className="mt-1 space-y-1.5">
                  <p className="text-[11.5px] text-muted">
                    <span className="font-medium text-text">Metadata fields:</span>{" "}
                    {report.structural.metadataFields.length === 0
                      ? "none"
                      : report.structural.metadataFields.map((field) => `${field.key}="${field.value}"`).join(", ")}
                  </p>
                  <p className="text-[11.5px] text-muted">
                    <span className="font-medium text-text">XMP metadata stream:</span>{" "}
                    {report.structural.hasXmpMetadata ? "present" : "none"}
                  </p>
                  <p className="text-[11.5px] text-muted">
                    <span className="font-medium text-text">Embedded attachments:</span>{" "}
                    {report.structural.embeddedFileCount}
                  </p>
                  <p className="text-[11.5px] text-muted">
                    <span className="font-medium text-text">Auto-run scripts:</span>{" "}
                    {report.structural.autoScriptActions.length === 0 ? "none" : report.structural.autoScriptActions.join(", ")}
                  </p>
                  <p className="text-[11.5px] text-muted">
                    <span className="font-medium text-text">XFA form data:</span>{" "}
                    {report.structural.hasXfa ? "present" : "none"}
                  </p>
                  <p className="text-[11.5px] text-muted">
                    <span className="font-medium text-text">Signature fields:</span>{" "}
                    {report.structural.signed ? "present" : "none"}
                  </p>
                </div>
              </Card>
              <ConversionNote>
                Invisible text is used by legitimate tools (searchable scans,
                screen-reader layers) as well as by leaky workflows - read the
                detail lines before deciding to remove anything.
              </ConversionNote>
            </>
          ) : null}
        </>
      )}
    </ToolShell>
  );
}
