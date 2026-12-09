import { useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { buttonClasses } from "@/components/ui/Button";
import { ToolShell, ToolStep } from "@/components/processing/ToolShell";
import { ConversionDropzone } from "@/components/conversion/ConversionDropzone";
import { ConversionErrorPanel } from "@/components/conversion/ConversionError";
import { ConversionProgressPanel } from "@/components/conversion/ConversionProgress";
import {
  OptionField,
} from "@/components/conversion/ConversionOptions";
import { PdfDocumentViewer, type PdfViewMetrics } from "@/components/pdf-editor/PdfDocumentViewer";
import {
  PageNavigation,
  PdfEditorToolbar,
  ZoomControls,
} from "@/components/pdf-editor/PdfEditorChrome";
import {
  ConversionError,
  toConversionError,
} from "@/core/conversion/conversion-errors";
import type { ConversionProgress } from "@/core/conversion/conversion-types";
import { inspectSelectedPdf, type SelectedPdf } from "@/core/pdf/selected-pdf";
import {
  inspectCertificate,
  performSecurityOperation,
  verifyPdfSignatures,
} from "@/core/security/security-client";
import type {
  CertificateInspection,
  SecurityOperationResult,
  SignatureVerification,
} from "@/core/security/security-types";
import {
  CertificateDetails,
  PasswordField,
  PdfInputDetails,
  SecurityResult,
} from "@/components/security/SecurityComponents";

const DEFAULT_BOX = { width: 220, height: 78 };

function SignatureVerdict({
  verification,
}: {
  verification: SignatureVerification;
}) {
  const intact = verification.valid;
  return (
    <Card
      className={
        intact
          ? "border-success/30 bg-success-soft/40"
          : "border-danger/30 bg-danger-soft/50"
      }
    >
      <div className="flex items-start gap-2.5">
        <Icon
          name={intact ? "ShieldCheck" : "AlertTriangle"}
          className={
            intact
              ? "mt-0.5 size-4 shrink-0 text-success"
              : "mt-0.5 size-4 shrink-0 text-danger"
          }
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[14px] font-semibold text-text">
              {intact
                ? "Signature is cryptographically intact"
                : "Signature is not intact"}
            </h2>
            <Badge tone={verification.trusted ? "success" : "warning"}>
              {verification.trusted ? "Trusted chain" : "Untrusted chain"}
            </Badge>
            <Badge tone="neutral">
              {verification.signatureCount} signature(s)
            </Badge>
          </div>
          <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
            Intactness proves the signed bytes were not changed after signing.
            Trust is a separate result based on the local certificate trust
            store. A self-signed certificate is intact but untrusted by default.
          </p>
          <ul className="mt-2 space-y-2">
            {verification.signatures.map((signature, index) => (
              <li
                key={index}
                className="rounded-[7px] border border-border bg-surface px-2.5 py-2 text-[12.5px]"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone={signature.intact ? "success" : "danger"}>
                    {signature.intact ? "Intact" : "Modified"}
                  </Badge>
                  <Badge tone={signature.valid ? "success" : "danger"}>
                    {signature.valid ? "Valid" : "Invalid"}
                  </Badge>
                  <Badge tone={signature.trusted ? "success" : "warning"}>
                    {signature.trusted ? "Trusted" : "Untrusted"}
                  </Badge>
                  {signature.coverage ? (
                    <span className="text-[11.5px] text-faint">
                      Coverage: {signature.coverage}
                    </span>
                  ) : null}
                </div>
                {signature.certificate ? (
                  <p className="mt-1 break-words text-[12px] text-muted">
                    {signature.certificate.subject}
                  </p>
                ) : null}
                {signature.summary ? (
                  <p className="mt-0.5 break-words text-[11.5px] text-faint">
                    {signature.summary}
                  </p>
                ) : null}
                {signature.trustProblems && signature.trustProblems.length > 0 ? (
                  <p className="mt-1 break-words text-[11.5px] text-warning">
                    {signature.trustProblems.join("; ")}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
          {verification.warnings.length > 0 ? (
            <ul className="mt-2 space-y-1">
              {verification.warnings.map((warning) => (
                <li key={warning.code} className="text-[12px] text-muted">
                  {warning.message}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
    </Card>
  );
}

export function SignPdfTool() {
  const [file, setFile] = useState<File | null>(null);
  const [selected, setSelected] = useState<SelectedPdf | null>(null);
  const [reading, setReading] = useState(false);
  const [pageNumber, setPageNumber] = useState(1);
  const [pageCount, setPageCount] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [fitWidth, setFitWidth] = useState(true);
  const [metrics, setMetrics] = useState<PdfViewMetrics | null>(null);
  const [box, setBox] = useState(DEFAULT_BOX);
  const [position, setPosition] = useState({ x: 36, y: 36 });
  const [preset, setPreset] = useState<"bottom-right" | "bottom-left" | "top-right" | "top-left" | "custom">("bottom-right");
  const [certificate, setCertificate] = useState<File | null>(null);
  const [certificatePassword, setCertificatePassword] = useState("");
  const [inspection, setInspection] = useState<CertificateInspection | null>(null);
  const [inspecting, setInspecting] = useState(false);
  const [signerName, setSignerName] = useState("");
  const [reason, setReason] = useState("");
  const [location, setLocation] = useState("");
  const [fieldName, setFieldName] = useState("Signature1");
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<ConversionProgress | null>(null);
  const [error, setError] = useState<ConversionError | null>(null);
  const [fileError, setFileError] = useState<ConversionError | null>(null);
  const [result, setResult] = useState<SecurityOperationResult | null>(null);
  const [verifyFile, setVerifyFile] = useState<File | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [verification, setVerification] = useState<SignatureVerification | null>(null);
  const [verifyError, setVerifyError] = useState<ConversionError | null>(null);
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

  const applyPreset = (
    next: typeof preset,
    pageWidth = metrics?.pageWidthPt ?? 612,
    pageHeight = metrics?.pageHeightPt ?? 792,
  ) => {
    setPreset(next);
    if (next === "custom") return;
    const margin = 36;
    const x =
      next.endsWith("right") ? Math.max(margin, pageWidth - margin - box.width) : margin;
    const y =
      next.startsWith("bottom")
        ? Math.max(margin, pageHeight - margin - box.height)
        : margin;
    setPosition({ x: Math.round(x), y: Math.round(y) });
  };

  const reset = () => {
    abortRef.current?.abort();
    clearObjectUrl();
    setFile(null);
    setSelected(null);
    setPageNumber(1);
    setPageCount(0);
    setMetrics(null);
    setBox(DEFAULT_BOX);
    setPreset("bottom-right");
    setPosition({ x: 36, y: 36 });
    setCertificate(null);
    setCertificatePassword("");
    setInspection(null);
    setSignerName("");
    setReason("");
    setLocation("");
    setFieldName("Signature1");
    setResult(null);
    setError(null);
    setFileError(null);
    setProgress(null);
    setRunning(false);
  };

  const addFile = async (files: File[]) => {
    const next = files[0];
    if (!next) return;
    abortRef.current?.abort();
    clearObjectUrl();
    setFileError(null);
    setError(null);
    setResult(null);
    setFile(null);
    setSelected(null);
    setReading(true);
    try {
      if (!/\.pdf$/i.test(next.name) && next.type !== "application/pdf") {
        throw new ConversionError("unsupported-format", "Choose a .pdf file.");
      }
      const inspected = await inspectSelectedPdf(next);
      setFile(next);
      setSelected(inspected);
      setPageCount(inspected.pageCount);
      setPageNumber(1);
      setMetrics(null);
      setPosition({ x: 36, y: 36 });
      setPreset("bottom-right");
    } catch (cause) {
      setFileError(toConversionError(cause));
    } finally {
      setReading(false);
    }
  };

  const addCertificate = (files: File[]) => {
    const next = files[0];
    if (!next) return;
    setCertificate(next);
    setInspection(null);
    setCertificatePassword("");
  };

  const inspect = async () => {
    if (!certificate) {
      setFileError(
        new ConversionError(
          "missing-certificate",
          "Choose a PKCS#12/PFX certificate first.",
        ),
      );
      return;
    }
    setFileError(null);
    setError(null);
    setInspecting(true);
    try {
      const next = await inspectCertificate(certificate, certificatePassword);
      setInspection(next);
    } catch (cause) {
      setInspection(null);
      setError(toConversionError(cause));
    } finally {
      setInspecting(false);
    }
  };

  const run = async () => {
    if (!file) return;
    setFileError(null);
    setError(null);
    setResult(null);
    clearObjectUrl();
    if (!certificate) {
      setFileError(
        new ConversionError(
          "missing-certificate",
          "Choose a PKCS#12/PFX certificate containing a private key.",
        ),
      );
      return;
    }
    if (!certificatePassword) {
      setFileError(
        new ConversionError(
          "invalid-certificate-password",
          "Enter the certificate password to load the private key.",
        ),
      );
      return;
    }
    if (position.x < 0 || position.y < 0) {
      setFileError(
        new ConversionError("invalid-placement", "Signature position cannot be negative."),
      );
      return;
    }
    setRunning(true);
    setProgress({
      phase: "preparing",
      percent: 1,
      message: "Preparing the PKCS#12 signer.",
    });
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const next = await performSecurityOperation(
        "sign",
        file,
        {
          certificate_password: certificatePassword,
          page: pageNumber - 1,
          box: {
            x: position.x,
            y: position.y,
            width: box.width,
            height: box.height,
          },
          signer_name: signerName,
          reason,
          location,
          field_name: fieldName,
        },
        {
          certificate,
          signal: controller.signal,
          onProgress: setProgress,
        },
      );
      objectUrlRef.current = next.output.objectUrl;
      setResult(next);
    } catch (cause) {
      setError(toConversionError(cause));
    } finally {
      setCertificatePassword("");
      if (!controller.signal.aborted) setRunning(false);
      abortRef.current = null;
    }
  };

  const runVerification = async () => {
    if (!verifyFile) return;
    setVerifyError(null);
    setVerification(null);
    setVerifying(true);
    try {
      setVerification(await verifyPdfSignatures(verifyFile));
    } catch (cause) {
      setVerifyError(toConversionError(cause));
    } finally {
      setVerifying(false);
    }
  };

  const cancel = () => {
    abortRef.current?.abort();
    setCertificatePassword("");
    setRunning(false);
    setProgress((current) =>
      current ? { ...current, phase: "cancelled", message: "Signing cancelled." } : null,
    );
  };

  const summaryIntact =
    result && result.summary.intact === true && result.summary.valid === true;
  const summaryCertificate = result?.summary.certificate as
    | CertificateInspection["certificate"]
    | undefined;

  return (
    <ToolShell
      title="Sign PDF"
      description="Apply a genuine cryptographic PKCS#7 signature using a PKCS#12/PFX certificate and validate it after signing. This is not a visual signature stamp."
      icon="PenLine"
      mode="local-service"
      aside={
        <>
          <Card>
            <h2 className="text-[14px] font-semibold text-text">
              What signing means
            </h2>
            <ul className="mt-1.5 space-y-1 text-[12px] leading-relaxed text-muted">
              <li>PKCS#7 signature with SHA-256 digest.</li>
              <li>Private key loaded from your PKCS#12 certificate.</li>
              <li>Signed bytes are verified immediately after signing.</li>
              <li>Self-signed certificates are intact but untrusted.</li>
              <li>A drawn image or text stamp is not a digital signature.</li>
            </ul>
          </Card>
          <Card className="border-warning/30 bg-warning-soft/40">
            <h2 className="text-[14px] font-semibold text-text">
              Certificate password
            </h2>
            <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
              The PFX password and private key are used only inside the isolated
              APOS service workspace while signing and are cleared from this
              form afterwards. APOS does not persist them.
            </p>
          </Card>
        </>
      }
    >
      {result ? (
        <SecurityResult
          result={result}
          title="Digitally signed PDF is ready"
          onReset={reset}
        >
          <Card
            className={
              summaryIntact
                ? "border-success/30 bg-success-soft/40"
                : "border-warning/30 bg-warning-soft/40"
            }
          >
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={summaryIntact ? "success" : "warning"}>
                {summaryIntact ? "Cryptographic signature intact" : "Validation warning"}
              </Badge>
              <Badge tone={result.summary.trusted ? "success" : "warning"}>
                {result.summary.trusted ? "Trusted chain" : "Untrusted chain"}
              </Badge>
            </div>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">
              {summaryIntact
                ? "The signed byte range was verified. A trusted result additionally requires the signing certificate chain to be trusted by the local trust store."
                : "The signature was created but validation did not report an intact and valid result. Do not treat this output as a verified signature."}
            </p>
          </Card>
          {summaryCertificate ? (
            <CertificateDetails
              certificate={summaryCertificate}
              title="Certificate used for this signature"
            />
          ) : null}
        </SecurityResult>
      ) : null}
      {fileError ? <ConversionErrorPanel error={fileError} /> : null}
      {error ? <ConversionErrorPanel error={error} /> : null}
      {running && progress ? (
        <ConversionProgressPanel progress={progress} onCancel={cancel} />
      ) : null}

      {!file ? (
        <ToolStep
          step={1}
          title="Choose a PDF to sign"
          description="The PDF is processed by the APOS local security service. Encrypted PDFs must be unlocked first."
        >
          <ConversionDropzone
            accept=".pdf,application/pdf"
            onFiles={(files) => void addFile(files)}
            disabled={reading || running}
            title="Drop a PDF to sign"
            hint="PDF only · source file is not changed"
            note="No visual stamp is used; this tool creates a cryptographic signature."
            icon="PenLine"
            inputLabel="Choose a PDF to sign"
          />
          {reading ? (
            <p className="mt-2 text-[12.5px] text-muted">Reading the PDF structure…</p>
          ) : null}
        </ToolStep>
      ) : (
        <>
          {selected ? <PdfInputDetails selected={selected} onReplace={reset} /> : null}

          <ToolStep
            step={2}
            title="Certificate"
            description="Import a PKCS#12/PFX file that contains both the signing certificate and its private key."
          >
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              <div>
                {certificate ? (
                  <div className="rounded-[7px] border border-border bg-surface-2 px-2.5 py-2">
                    <div className="flex items-center gap-2">
                      <Icon name="FileText" className="size-4 text-muted" />
                      <span className="min-w-0 flex-1 truncate text-[13px] text-text">
                        {certificate.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setCertificate(null);
                          setInspection(null);
                          setCertificatePassword("");
                        }}
                        className="text-[12px] text-accent hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ) : (
                  <ConversionDropzone
                    accept=".pfx,.p12,.pkcs12,application/x-pkcs12"
                    onFiles={addCertificate}
                    disabled={running}
                    title="Choose a PKCS#12 certificate"
                    hint=".pfx, .p12 or .pkcs12"
                    icon="FileText"
                    inputLabel="Choose a PKCS#12 signing certificate"
                  />
                )}
              </div>
              <div className="space-y-2">
                <PasswordField
                  id="sign-certificate-password"
                  label="Certificate password"
                  value={certificatePassword}
                  onChange={(value) => {
                    setCertificatePassword(value);
                    setInspection(null);
                  }}
                  hint="Used to decrypt the private key locally."
                  disabled={running}
                />
                <button
                  type="button"
                  onClick={() => void inspect()}
                  disabled={!certificate || !certificatePassword || inspecting || running}
                  className={buttonClasses("secondary", "sm")}
                >
                  <Icon
                    name={inspecting ? "LoaderCircle" : "FileSearch"}
                    className={inspecting ? "size-3.5 animate-spin" : "size-3.5"}
                  />
                  Inspect certificate
                </button>
              </div>
            </div>
            {inspection ? <CertificateDetails certificate={inspection.certificate} /> : null}
          </ToolStep>

          <ToolStep
            step={3}
            title="Signature placement and details"
            description="The visible signature field shows the signer identity and signing metadata. The cryptographic signature covers the document bytes."
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <OptionField label="Signer name">
                <input
                  value={signerName}
                  onChange={(event) => setSignerName(event.target.value)}
                  placeholder="Alice Example"
                  disabled={running}
                  className="h-8 w-full rounded-[6px] border border-border bg-surface px-2 text-[13px] text-text outline-none focus:border-accent/50"
                />
              </OptionField>
              <OptionField label="Signature field name">
                <input
                  value={fieldName}
                  onChange={(event) => setFieldName(event.target.value)}
                  placeholder="Signature1"
                  disabled={running}
                  className="h-8 w-full rounded-[6px] border border-border bg-surface px-2 text-[13px] text-text outline-none focus:border-accent/50"
                />
              </OptionField>
              <OptionField label="Reason (optional)">
                <input
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  placeholder="Approved for release"
                  disabled={running}
                  className="h-8 w-full rounded-[6px] border border-border bg-surface px-2 text-[13px] text-text outline-none focus:border-accent/50"
                />
              </OptionField>
              <OptionField label="Location (optional)">
                <input
                  value={location}
                  onChange={(event) => setLocation(event.target.value)}
                  placeholder="Local APOS"
                  disabled={running}
                  className="h-8 w-full rounded-[6px] border border-border bg-surface px-2 text-[13px] text-text outline-none focus:border-accent/50"
                />
              </OptionField>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
              <OptionField label="Preset">
                <select
                  value={preset}
                  onChange={(event) =>
                    applyPreset(event.target.value as typeof preset)
                  }
                  disabled={running}
                  className="h-8 w-full rounded-[6px] border border-border bg-surface px-1.5 text-[13px] text-text outline-none focus:border-accent/50"
                >
                  <option value="bottom-right">Bottom right</option>
                  <option value="bottom-left">Bottom left</option>
                  <option value="top-right">Top right</option>
                  <option value="top-left">Top left</option>
                  <option value="custom">Custom</option>
                </select>
              </OptionField>
              <OptionField label="Width (pt)">
                <input
                  type="number"
                  min={60}
                  max={500}
                  value={box.width}
                  onChange={(event) => {
                    setBox((current) => ({
                      ...current,
                      width: Math.max(60, Math.min(500, Number(event.target.value) || 60)),
                    }));
                    setPreset("custom");
                  }}
                  disabled={running}
                  className="h-8 w-full rounded-[6px] border border-border bg-surface px-2 text-[13px] text-text outline-none focus:border-accent/50"
                />
              </OptionField>
              <OptionField label="Height (pt)">
                <input
                  type="number"
                  min={30}
                  max={240}
                  value={box.height}
                  onChange={(event) => {
                    setBox((current) => ({
                      ...current,
                      height: Math.max(30, Math.min(240, Number(event.target.value) || 30)),
                    }));
                    setPreset("custom");
                  }}
                  disabled={running}
                  className="h-8 w-full rounded-[6px] border border-border bg-surface px-2 text-[13px] text-text outline-none focus:border-accent/50"
                />
              </OptionField>
              <OptionField label="X from left (pt)">
                <input
                  type="number"
                  min={0}
                  value={position.x}
                  onChange={(event) => {
                    setPosition((current) => ({
                      ...current,
                      x: Math.max(0, Number(event.target.value) || 0),
                    }));
                    setPreset("custom");
                  }}
                  disabled={running}
                  className="h-8 w-full rounded-[6px] border border-border bg-surface px-2 text-[13px] text-text outline-none focus:border-accent/50"
                />
              </OptionField>
              <OptionField label="Y from top (pt)">
                <input
                  type="number"
                  min={0}
                  value={position.y}
                  onChange={(event) => {
                    setPosition((current) => ({
                      ...current,
                      y: Math.max(0, Number(event.target.value) || 0),
                    }));
                    setPreset("custom");
                  }}
                  disabled={running}
                  className="h-8 w-full rounded-[6px] border border-border bg-surface px-2 text-[13px] text-text outline-none focus:border-accent/50"
                />
              </OptionField>
              <OptionField label="Signed page">
                <span className="flex h-8 items-center text-[13px] text-text">
                  Page {pageNumber} of {pageCount || 1}
                </span>
              </OptionField>
            </div>

            <div className="mt-3">
              <PdfEditorToolbar>
                <PageNavigation
                  pageNumber={pageNumber}
                  pageCount={pageCount || 1}
                  onChange={setPageNumber}
                />
                <span className="mx-1 hidden h-5 w-px bg-border sm:block" />
                <ZoomControls
                  zoom={zoom}
                  fitWidth={fitWidth}
                  onZoom={(next) => {
                    setFitWidth(false);
                    setZoom(next);
                  }}
                  onFitWidth={setFitWidth}
                />
              </PdfEditorToolbar>
              {file ? (
                <PdfDocumentViewer
                  file={file}
                  pageNumber={pageNumber}
                  zoom={zoom}
                  fitWidth={fitWidth}
                  onMetrics={(next) => {
                    setMetrics(next);
                    if (preset !== "custom") {
                      applyPreset(preset, next.pageWidthPt, next.pageHeightPt);
                    }
                  }}
                  renderOverlay={() => (
                    <div
                      className="pointer-events-none absolute border-2 border-dashed border-accent bg-accent/10"
                      style={{
                        left: `${position.x * (metrics?.scale ?? 1)}px`,
                        top: `${position.y * (metrics?.scale ?? 1)}px`,
                        width: `${box.width * (metrics?.scale ?? 1)}px`,
                        height: `${box.height * (metrics?.scale ?? 1)}px`,
                      }}
                    >
                      <span className="absolute -top-5 left-0 whitespace-nowrap rounded bg-accent px-1 text-[10px] font-medium text-accent-contrast">
                        Signature field
                      </span>
                    </div>
                  )}
                />
              ) : null}
              <p className="mt-1.5 text-[11.5px] text-faint">
                The preview box is approximate on rotated pages. The local
                service maps the placement onto the page&apos;s crop box.
              </p>
            </div>
          </ToolStep>

          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[14px] font-medium text-text">
                  Sign with the loaded certificate
                </p>
                <p className="mt-0.5 text-[12.5px] text-muted">
                  Page {pageNumber} · PKCS#7 · verified after signing · password
                  clears after processing
                </p>
              </div>
              <button
                type="button"
                onClick={() => void run()}
                disabled={running || !certificate || !certificatePassword}
                className={buttonClasses("primary", "md")}
              >
                <Icon name="PenLine" className="size-4" />
                Sign PDF
              </button>
            </div>
          </Card>
        </>
      )}

      <ToolStep
        step={file ? 4 : 2}
        title="Verify an existing signature"
        description="Inspect any signed PDF cryptographically. This is independent of the signing workflow above."
      >
        {verifyFile ? (
          <div className="rounded-[7px] border border-border bg-surface-2 px-2.5 py-2">
            <div className="flex items-center gap-2">
              <Icon name="FileText" className="size-4 text-muted" />
              <span className="min-w-0 flex-1 truncate text-[13px] text-text">
                {verifyFile.name}
              </span>
              <button
                type="button"
                onClick={() => {
                  setVerifyFile(null);
                  setVerification(null);
                  setVerifyError(null);
                }}
                className="text-[12px] text-accent hover:underline"
              >
                Remove
              </button>
            </div>
          </div>
        ) : (
          <ConversionDropzone
            accept=".pdf,application/pdf"
            onFiles={(files) => {
              const next = files[0];
              if (!next) return;
              setVerifyFile(next);
              setVerification(null);
              setVerifyError(null);
            }}
            disabled={verifying}
            title="Choose a signed PDF to verify"
            hint="PDF only · no password or certificate required"
            icon="FileSearch"
            inputLabel="Choose a signed PDF to verify"
          />
        )}
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void runVerification()}
            disabled={!verifyFile || verifying}
            className={buttonClasses("secondary", "sm")}
          >
            <Icon
              name={verifying ? "LoaderCircle" : "ShieldCheck"}
              className={verifying ? "size-3.5 animate-spin" : "size-3.5"}
            />
            Verify signature
          </button>
        </div>
        {verifyError ? (
          <div className="mt-2">
            <ConversionErrorPanel error={verifyError} />
          </div>
        ) : null}
        {verification ? (
          <div className="mt-2">
            <SignatureVerdict verification={verification} />
          </div>
        ) : null}
      </ToolStep>
    </ToolShell>
  );
}
