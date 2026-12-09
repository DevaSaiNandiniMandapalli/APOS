import { useState } from "react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Icon } from "@/components/ui/Icon";
import { buttonClasses } from "@/components/ui/Button";
import { ToolShell, ToolStep } from "@/components/processing/ToolShell";
import { ConversionDropzone } from "@/components/conversion/ConversionDropzone";
import { ConversionErrorPanel } from "@/components/conversion/ConversionError";
import { ConversionPrivacyDisclosure } from "@/components/conversion/ConversionPrivacyDisclosure";
import { ConversionError, toConversionError } from "@/core/conversion/conversion-errors";
import { downloadBytes } from "@/core/conversion/download";
import { formatBytes, PROCESSING_LIMITS } from "@/core/engine/processing-limits";
import {
  ProcessingError,
} from "@/core/engine/processing-errors";
import {
  buildDocumentPassport,
  parsePassportJson,
  passportFileName,
  passportJsonBytes,
  verifyDocumentAgainstPassport,
  type DocumentPassport,
  type PassportVerification,
} from "@/core/passport/document-passport";

type Mode = "create" | "verify";

const DOCUMENT_ACCEPT =
  ".pdf,.docx,.xlsx,.pptx,.odt,.ods,.odp,.txt,.md,.markdown,.csv,.json,.png,.jpg,.jpeg,.webp,.gif,.bmp,.zip,application/pdf,application/octet-stream,text/plain,text/markdown,text/csv,application/json,image/*";

function passportError(cause: unknown): ConversionError {
  if (cause instanceof ProcessingError) {
    return new ConversionError(cause.code, cause.message, cause.detail);
  }
  return toConversionError(cause);
}

function hashPreview(hash: string): string {
  return `${hash.slice(0, 16)}…${hash.slice(-16)}`;
}

function DocumentSummary({ passport }: { passport: DocumentPassport }) {
  const metadata = passport.document.metadata;
  return (
    <Card className="border-success/30 bg-success-soft/35">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[15px] font-semibold text-text">Document passport generated</h2>
            <Badge tone="success">SHA-256 fingerprint</Badge>
          </div>
          <p className="mt-1 text-[12.5px] text-muted">
            {passport.document.name} · {passport.document.format} ·{" "}
            {formatBytes(passport.document.size)}
            {passport.document.pageCount !== undefined
              ? ` · ${passport.document.pageCount} page${passport.document.pageCount === 1 ? "" : "s"}`
              : ""}
          </p>
        </div>
        <Badge tone="neutral">Passport v{passport.passportVersion}</Badge>
      </div>
      <dl className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div className="rounded-[7px] border border-border bg-surface/65 p-2.5">
          <dt className="text-[11.5px] text-faint">SHA-256 fingerprint</dt>
          <dd className="mt-0.5 break-all font-mono text-[12px] text-text" title={passport.document.sha256}>
            {hashPreview(passport.document.sha256)}
          </dd>
        </div>
        <div className="rounded-[7px] border border-border bg-surface/65 p-2.5">
          <dt className="text-[11.5px] text-faint">Created</dt>
          <dd className="mt-0.5 text-[12.5px] text-text">
            {new Date(passport.createdAt).toLocaleString()}
          </dd>
        </div>
        <div className="rounded-[7px] border border-border bg-surface/65 p-2.5">
          <dt className="text-[11.5px] text-faint">Format / MIME</dt>
          <dd className="mt-0.5 text-[12.5px] text-text">
            {passport.document.format} · {passport.document.mimeType}
          </dd>
        </div>
        <div className="rounded-[7px] border border-border bg-surface/65 p-2.5">
          <dt className="text-[11.5px] text-faint">Authenticity</dt>
          <dd className="mt-0.5 text-[12.5px] text-text">Not evaluated (unsigned passport)</dd>
        </div>
      </dl>
      {metadata && Object.keys(metadata).length > 0 ? (
        <div className="mt-3 rounded-[7px] border border-border bg-surface/65 p-2.5">
          <p className="text-[11.5px] font-medium text-faint">Captured metadata</p>
          <dl className="mt-1 grid grid-cols-1 gap-x-4 gap-y-1 text-[12px] sm:grid-cols-2">
            {Object.entries(metadata).map(([key, value]) => (
              <div key={key} className="min-w-0">
                <dt className="inline text-faint">{key}: </dt>
                <dd className="inline break-words text-text">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}
      <p className="mt-3 text-[12px] leading-relaxed text-muted">
        This passport is an unsigned integrity record. A matching fingerprint proves
        byte identity only; it does not prove authorship, origin or legal authenticity.
      </p>
    </Card>
  );
}

function VerificationSummary({ verification }: { verification: PassportVerification }) {
  const match = verification.status === "match";
  return (
    <Card
      className={
        match
          ? "border-success/30 bg-success-soft/40"
          : "border-danger/30 bg-danger-soft/40"
      }
    >
      <div className="flex items-start gap-2.5">
        <Icon
          name={match ? "ShieldCheck" : "AlertTriangle"}
          className={match ? "mt-0.5 size-4 shrink-0 text-success" : "mt-0.5 size-4 shrink-0 text-danger"}
        />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[15px] font-semibold text-text">
              {match ? "Document matches the passport" : "Document does not match the passport"}
            </h2>
            <Badge tone={match ? "success" : "danger"}>{match ? "Byte identity verified" : "Mismatch"}</Badge>
          </div>
          <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{verification.message}</p>
        </div>
      </div>
      <dl className="mt-3 grid grid-cols-1 gap-2 text-[12px] sm:grid-cols-2">
        <div className="rounded-[7px] bg-surface/70 p-2.5">
          <dt className="text-[11.5px] text-faint">Expected fingerprint</dt>
          <dd className="mt-0.5 break-all font-mono text-[11.5px] text-text">
            {verification.expectedSha256}
          </dd>
        </div>
        <div className="rounded-[7px] bg-surface/70 p-2.5">
          <dt className="text-[11.5px] text-faint">Actual fingerprint</dt>
          <dd className="mt-0.5 break-all font-mono text-[11.5px] text-text">
            {verification.actualSha256}
          </dd>
        </div>
        <div className="rounded-[7px] bg-surface/70 p-2.5">
          <dt className="text-[11.5px] text-faint">Size</dt>
          <dd className="mt-0.5 text-[12.5px] text-text">
            expected {formatBytes(verification.expectedSize)} · actual{" "}
            {formatBytes(verification.actualSize)}
          </dd>
        </div>
        <div className="rounded-[7px] bg-surface/70 p-2.5">
          <dt className="text-[11.5px] text-faint">Document name</dt>
          <dd className="mt-0.5 break-words text-[12.5px] text-text">
            expected {verification.expectedName} · actual {verification.actualName}
          </dd>
        </div>
      </dl>
      <p className="mt-3 rounded-[7px] border border-border bg-surface/65 px-2.5 py-2 text-[12px] leading-relaxed text-muted">
        Authenticity is <span className="font-medium text-text">not evaluated</span>.
        This passport has no digital signature. A matching hash proves the selected
        bytes match the recorded bytes, not who created or approved the document.
      </p>
    </Card>
  );
}

export function DocumentPassportTool() {
  const [mode, setMode] = useState<Mode>("create");
  const [documentFile, setDocumentFile] = useState<File | null>(null);
  const [passport, setPassport] = useState<DocumentPassport | null>(null);
  const [passportBytes, setPassportBytes] = useState<Uint8Array | null>(null);
  const [passportJsonFile, setPassportJsonFile] = useState<File | null>(null);
  const [importedPassport, setImportedPassport] = useState<DocumentPassport | null>(null);
  const [verification, setVerification] = useState<PassportVerification | null>(null);
  const [verificationDocument, setVerificationDocument] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ConversionError | null>(null);

  const reset = () => {
    setDocumentFile(null);
    setPassport(null);
    setPassportBytes(null);
    setPassportJsonFile(null);
    setImportedPassport(null);
    setVerification(null);
    setVerificationDocument(null);
    setError(null);
  };

  const chooseDocument = (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setDocumentFile(file);
    setPassport(null);
    setPassportBytes(null);
    setVerification(null);
    setError(null);
  };

  const createPassport = async () => {
    if (!documentFile) return;
    setBusy(true);
    setError(null);
    try {
      const next = await buildDocumentPassport(documentFile);
      setPassport(next);
      setPassportBytes(passportJsonBytes(next));
    } catch (cause) {
      setError(passportError(cause));
    } finally {
      setBusy(false);
    }
  };

  const importPassport = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setError(null);
    setVerification(null);
    try {
      const text = await file.text();
      const next = await parsePassportJson(text);
      setPassportJsonFile(file);
      setImportedPassport(next);
    } catch (cause) {
      setPassportJsonFile(file);
      setImportedPassport(null);
      setError(passportError(cause));
    }
  };

  const verify = async () => {
    if (!verificationDocument || !importedPassport) return;
    setBusy(true);
    setError(null);
    try {
      setVerification(
        await verifyDocumentAgainstPassport(verificationDocument, importedPassport),
      );
    } catch (cause) {
      setError(passportError(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolShell
      title="Document Passport"
      description="Create a reproducible SHA-256 fingerprint and a structured JSON passport, then verify a document against its passport. Byte identity is checked locally; authenticity is not claimed."
      icon="Fingerprint"
      mode="browser"
      limits={
        <>
          Up to {formatBytes(PROCESSING_LIMITS.maxFileBytes)} per document and 512 KB per
          passport JSON. Fingerprinting and verification run in this browser tab.
        </>
      }
      aside={
        <>
          <ConversionPrivacyDisclosure mode="browser" />
          <Card>
            <h2 className="text-[14px] font-semibold text-text">What it proves</h2>
            <ul className="mt-1.5 space-y-1 text-[12.5px] leading-relaxed text-muted">
              <li>A reproducible SHA-256 byte fingerprint.</li>
              <li>Whether a selected file exactly matches a recorded fingerprint.</li>
              <li>Whether the recorded size and name still match.</li>
              <li>Detects byte-level modification or a different file.</li>
            </ul>
          </Card>
          <Card className="border-warning/30 bg-warning-soft/40">
            <h2 className="text-[14px] font-semibold text-text">What it does not prove</h2>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">
              A hash is not a signature. A matching passport does not prove authorship,
              approval, origin or legal authenticity. APOS does not store private keys
              or issue signed passports in this phase.
            </p>
          </Card>
          <Card>
            <h2 className="text-[14px] font-semibold text-text">Privacy</h2>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">
              The document stays in the tab. The generated passport contains the
              fingerprint, basic metadata and processing information; review it before
              sharing.
            </p>
          </Card>
        </>
      }
    >
      {error ? <ConversionErrorPanel error={error} /> : null}

      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => {
            setMode("create");
            setError(null);
          }}
          aria-pressed={mode === "create"}
          className={buttonClasses(mode === "create" ? "primary" : "secondary", "sm")}
        >
          <Icon name="Fingerprint" className="size-3.5" />
          Create passport
        </button>
        <button
          type="button"
          onClick={() => {
            setMode("verify");
            setError(null);
          }}
          aria-pressed={mode === "verify"}
          className={buttonClasses(mode === "verify" ? "primary" : "secondary", "sm")}
        >
          <Icon name="FileSearch" className="size-3.5" />
          Verify against passport
        </button>
      </div>

      {mode === "create" ? (
        <>
          {!documentFile ? (
            <ToolStep
              step={1}
              title="Choose a document"
              description="PDF, Office, image, text, ZIP or another local file. The file is read locally."
            >
              <ConversionDropzone
                accept={DOCUMENT_ACCEPT}
                onFiles={chooseDocument}
                disabled={busy}
                title="Drop a document"
                hint="Choose any document to fingerprint"
                icon="Fingerprint"
                inputLabel="Choose a document for its passport"
              />
            </ToolStep>
          ) : (
            <>
              <Card>
                <div className="flex flex-wrap items-start gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-[8px] border border-border bg-surface-2 text-muted">
                    <Icon name="Fingerprint" className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-medium text-text">{documentFile.name}</p>
                    <p className="mt-0.5 text-[12.5px] text-muted">
                      {formatBytes(documentFile.size)} · {documentFile.type || "unknown MIME type"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={reset}
                    disabled={busy}
                    className={buttonClasses("ghost", "sm", "h-8 px-2 text-[12.5px]")}
                  >
                    Replace / reset
                  </button>
                </div>
              </Card>

              {!passport ? (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void createPassport()}
                    disabled={busy}
                    className={buttonClasses("primary", "md")}
                  >
                    <Icon name={busy ? "LoaderCircle" : "Fingerprint"} className={busy ? "size-4 animate-spin" : "size-4"} />
                    {busy ? "Fingerprinting" : "Generate document passport"}
                  </button>
                  <span className="text-[12px] text-faint">
                    SHA-256 runs in this browser via Web Crypto.
                  </span>
                </div>
              ) : (
                <>
                  <DocumentSummary passport={passport} />
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (!passportBytes || !documentFile) return;
                        downloadBytes(
                          passportBytes,
                          passportFileName(documentFile.name),
                          "application/json",
                        );
                      }}
                      disabled={!passportBytes}
                      className={buttonClasses("primary", "md")}
                    >
                      <Icon name="Download" className="size-4" />
                      Download passport JSON
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMode("verify");
                        setImportedPassport(passport);
                        setPassportJsonFile(
                          new File(
                            [passportJsonBytes(passport) as BlobPart],
                            passportFileName(documentFile?.name ?? "document"),
                            { type: "application/json" },
                          ),
                        );
                        setVerificationDocument(documentFile);
                        setVerification(null);
                        setError(null);
                      }}
                      className={buttonClasses("secondary", "md")}
                    >
                      Verify this document
                    </button>
                  </div>
                </>
              )}
            </>
          )}
        </>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <ToolStep
              step={1}
              title="Import a passport"
              description="Choose the JSON passport to verify against."
            >
              {passportJsonFile && importedPassport ? (
                <div className="mb-2 rounded-[7px] border border-border bg-surface-2 px-2.5 py-2">
                  <p className="truncate text-[12.5px] text-text">{passportJsonFile.name}</p>
                  <p className="mt-0.5 text-[11.5px] text-faint">
                    {importedPassport.document.name} · {importedPassport.document.format} ·{" "}
                    {new Date(importedPassport.createdAt).toLocaleDateString()}
                  </p>
                </div>
              ) : null}
              <ConversionDropzone
                accept=".json,application/json"
                onFiles={(files) => void importPassport(files)}
                disabled={busy}
                title="Drop passport JSON"
                hint="Choose a previously exported APOS passport"
                icon="FileSearch"
                inputLabel="Choose a passport JSON file"
              />
            </ToolStep>
            <ToolStep
              step={2}
              title="Choose the document"
              description="The selected bytes are compared with the passport fingerprint."
            >
              {verificationDocument ? (
                <div className="mb-2 flex items-center gap-2 rounded-[7px] border border-border bg-surface-2 px-2.5 py-2">
                  <Icon name="FileText" className="size-4 shrink-0 text-muted" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12.5px] text-text">{verificationDocument.name}</p>
                    <p className="text-[11.5px] text-faint">{formatBytes(verificationDocument.size)}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setVerificationDocument(null);
                      setVerification(null);
                    }}
                    className="text-[11.5px] text-accent hover:underline"
                  >
                    Clear
                  </button>
                </div>
              ) : null}
              <ConversionDropzone
                accept={DOCUMENT_ACCEPT}
                onFiles={(files) => {
                  setVerificationDocument(files[0] ?? null);
                  setVerification(null);
                  setError(null);
                }}
                disabled={busy}
                title="Drop the document"
                hint="Choose the file to verify"
                icon="FileText"
                inputLabel="Choose a document to verify"
              />
            </ToolStep>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void verify()}
              disabled={busy || !importedPassport || !verificationDocument}
              className={buttonClasses("primary", "md")}
            >
              <Icon name="ShieldCheck" className="size-4" />
              Verify document
            </button>
            <button
              type="button"
              onClick={reset}
              disabled={busy}
              className={buttonClasses("ghost", "sm")}
            >
              Reset
            </button>
            <span className="text-[12px] text-faint">
              Byte comparison only; no authenticity or signature claim.
            </span>
          </div>
          {verification ? <VerificationSummary verification={verification} /> : null}
        </>
      )}
    </ToolShell>
  );
}
