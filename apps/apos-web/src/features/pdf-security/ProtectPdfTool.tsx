import { useEffect, useRef, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { buttonClasses } from "@/components/ui/Button";
import { ToolShell, ToolStep } from "@/components/processing/ToolShell";
import { ConversionDropzone } from "@/components/conversion/ConversionDropzone";
import { ConversionErrorPanel } from "@/components/conversion/ConversionError";
import { ConversionProgressPanel } from "@/components/conversion/ConversionProgress";
import { ConversionNote } from "@/components/conversion/ConversionOptions";
import {
  ConversionError,
  toConversionError,
} from "@/core/conversion/conversion-errors";
import type { ConversionProgress } from "@/core/conversion/conversion-types";
import { inspectSelectedPdf, type SelectedPdf } from "@/core/pdf/selected-pdf";
import { performSecurityOperation } from "@/core/security/security-client";
import type { SecurityOperationResult } from "@/core/security/security-types";
import {
  FileDetails,
  PasswordField,
  PdfInputDetails,
  PermissionToggle,
  SecurityResult,
} from "@/components/security/SecurityComponents";

export function ProtectPdfTool() {
  const [file, setFile] = useState<File | null>(null);
  const [selected, setSelected] = useState<SelectedPdf | null>(null);
  const [reading, setReading] = useState(false);
  const [fileError, setFileError] = useState<ConversionError | null>(null);
  const [userPassword, setUserPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [ownerPassword, setOwnerPassword] = useState("");
  const [allowPrint, setAllowPrint] = useState(true);
  const [allowCopy, setAllowCopy] = useState(false);
  const [allowModify, setAllowModify] = useState(false);
  const [allowAnnotations, setAllowAnnotations] = useState(false);
  const [allowForms, setAllowForms] = useState(true);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<ConversionProgress | null>(null);
  const [error, setError] = useState<ConversionError | null>(null);
  const [result, setResult] = useState<SecurityOperationResult | null>(null);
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

  const clearSecrets = () => {
    setUserPassword("");
    setConfirmPassword("");
    setOwnerPassword("");
  };

  const reset = () => {
    abortRef.current?.abort();
    clearObjectUrl();
    setFile(null);
    setSelected(null);
    setFileError(null);
    setError(null);
    setResult(null);
    setProgress(null);
    setRunning(false);
    clearSecrets();
  };

  const addFile = async (files: File[]) => {
    const next = files[0];
    if (!next) return;
    abortRef.current?.abort();
    clearObjectUrl();
    setFileError(null);
    setError(null);
    setResult(null);
    setProgress(null);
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
    } catch (cause) {
      setFileError(toConversionError(cause));
    } finally {
      setReading(false);
    }
  };

  const run = async () => {
    if (!file) return;
    setFileError(null);
    setError(null);
    setResult(null);
    clearObjectUrl();
    if (!userPassword) {
      setFileError(
        new ConversionError(
          "invalid-password",
          "Enter the user/open password that will be required to open this PDF.",
        ),
      );
      return;
    }
    if (userPassword !== confirmPassword) {
      setFileError(
        new ConversionError(
          "password-mismatch",
          "The user password and confirmation do not match.",
        ),
      );
      return;
    }
    if (userPassword.length > 128 || ownerPassword.length > 128) {
      setFileError(
        new ConversionError(
          "invalid-password",
          "Passwords must be at most 128 characters.",
        ),
      );
      return;
    }
    setRunning(true);
    setProgress({
      phase: "preparing",
      percent: 1,
      message: "Preparing AES-256 protection.",
    });
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const next = await performSecurityOperation(
        "protect",
        file,
        {
          user_password: userPassword,
          owner_password: ownerPassword,
          allow_print: allowPrint,
          allow_copy: allowCopy,
          allow_modify: allowModify,
          allow_annotations: allowAnnotations,
          allow_forms: allowForms,
        },
        { signal: controller.signal, onProgress: setProgress },
      );
      objectUrlRef.current = next.output.objectUrl;
      setResult(next);
    } catch (cause) {
      setError(toConversionError(cause));
    } finally {
      clearSecrets();
      if (!controller.signal.aborted) setRunning(false);
      abortRef.current = null;
    }
  };

  const cancel = () => {
    abortRef.current?.abort();
    setRunning(false);
    setProgress((current) =>
      current ? { ...current, phase: "cancelled", message: "Protection cancelled." } : null,
    );
    clearSecrets();
  };

  return (
    <ToolShell
      title="Protect PDF"
      description="Encrypt a PDF with a real AES-256 password and optional permission flags. The original file is never overwritten."
      icon="ShieldCheck"
      mode="local-service"
      aside={
        <>
          <Card>
            <h2 className="text-[14px] font-semibold text-text">
              Encryption details
            </h2>
            <ul className="mt-1.5 space-y-1 text-[12px] leading-relaxed text-muted">
              <li>Standard security handler, AES-256 (AESV3, revision 6).</li>
              <li>Opening the output requires the user password.</li>
              <li>Permissions are advisory flags, not tamper-proof DRM.</li>
              <li>The password is cleared from the form after processing.</li>
              <li>No password is logged, stored or placed in a URL.</li>
            </ul>
          </Card>
          <Card className="border-warning/30 bg-warning-soft/40">
            <h2 className="text-[14px] font-semibold text-text">
              Permission limits
            </h2>
            <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
              Some viewers ignore PDF permission flags. Use a strong password
              and share the output only with intended recipients.
            </p>
          </Card>
        </>
      }
    >
      {result ? (
        <SecurityResult
          result={result}
          title="Protected PDF is ready"
          onReset={reset}
        />
      ) : null}
      {fileError ? <ConversionErrorPanel error={fileError} /> : null}
      {error ? <ConversionErrorPanel error={error} /> : null}
      {running && progress ? (
        <ConversionProgressPanel progress={progress} onCancel={cancel} />
      ) : null}

      {!file ? (
        <ToolStep
          step={1}
          title="Choose a PDF to protect"
          description="Input is processed by the APOS local security service on this computer."
        >
          <ConversionDropzone
            accept=".pdf,application/pdf"
            onFiles={(files) => void addFile(files)}
            disabled={reading || running}
            title="Drop a PDF to encrypt"
            hint="PDF only · original file is not changed"
            note="The password is sent over an encrypted connection to the APOS service and is never stored."
            icon="ShieldCheck"
            inputLabel="Choose a PDF to protect"
          />
          {reading ? (
            <p className="mt-2 text-[12.5px] text-muted">Reading the PDF structure…</p>
          ) : null}
        </ToolStep>
      ) : (
        <>
          {selected ? (
            <PdfInputDetails selected={selected} onReplace={reset} />
          ) : (
            <FileDetails file={file} onReplace={reset} />
          )}

          <ToolStep
            step={2}
            title="Passwords"
            description="The user password is required to open the protected PDF. The owner password is optional and controls unrestricted access in compliant viewers."
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <PasswordField
                id="protect-user-password"
                label="User / open password"
                value={userPassword}
                onChange={setUserPassword}
                hint="Required. Use a long, unique password."
                disabled={running}
              />
              <PasswordField
                id="protect-confirm-password"
                label="Confirm user password"
                value={confirmPassword}
                onChange={setConfirmPassword}
                hint="Must match exactly."
                disabled={running}
              />
              <div className="sm:col-span-2">
                <PasswordField
                  id="protect-owner-password"
                  label="Owner password (optional)"
                  value={ownerPassword}
                  onChange={setOwnerPassword}
                  hint="If blank, the owner password is the same as the user password."
                  disabled={running}
                />
              </div>
            </div>
          </ToolStep>

          <ToolStep
            step={3}
            title="Permissions"
            description="These flags request allowed operations. They do not prevent a determined recipient from using other software."
          >
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <PermissionToggle
                label="Allow printing"
                description="Permit printing and print-representation operations."
                checked={allowPrint}
                onChange={setAllowPrint}
                disabled={running}
              />
              <PermissionToggle
                label="Allow copying text"
                description="Permit text and graphics extraction."
                checked={allowCopy}
                onChange={setAllowCopy}
                disabled={running}
              />
              <PermissionToggle
                label="Allow modification"
                description="Permit content and document assembly changes."
                checked={allowModify}
                onChange={setAllowModify}
                disabled={running}
              />
              <PermissionToggle
                label="Allow annotations"
                description="Permit adding or modifying annotations."
                checked={allowAnnotations}
                onChange={setAllowAnnotations}
                disabled={running}
              />
              <PermissionToggle
                label="Allow form filling"
                description="Permit filling existing form fields."
                checked={allowForms}
                onChange={setAllowForms}
                disabled={running}
              />
            </div>
            <ConversionNote>
              The output is verified by reopening it: blank and incorrect
              passwords must fail, the user and owner passwords must open it,
              and the encryption dictionary must report AESV3/R6.
            </ConversionNote>
          </ToolStep>

          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[14px] font-medium text-text">
                  Encrypt with AES-256
                </p>
                <p className="mt-0.5 text-[12.5px] text-muted">
                  {selected?.pageCount ?? 0} page(s) · output is a new file ·
                  passwords clear after processing
                </p>
              </div>
              <button
                type="button"
                onClick={() => void run()}
                disabled={running || !userPassword || !confirmPassword}
                className={buttonClasses("primary", "md")}
              >
                <Icon name="ShieldCheck" className="size-4" />
                Protect PDF
              </button>
            </div>
          </Card>
        </>
      )}
    </ToolShell>
  );
}
