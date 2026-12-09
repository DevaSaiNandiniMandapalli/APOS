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
import { performSecurityOperation } from "@/core/security/security-client";
import type { SecurityOperationResult } from "@/core/security/security-types";
import {
  FileDetails,
  PasswordField,
  SecurityResult,
} from "@/components/security/SecurityComponents";

export function UnlockPdfTool() {
  const [file, setFile] = useState<File | null>(null);
  const [password, setPassword] = useState("");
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

  const reset = () => {
    abortRef.current?.abort();
    clearObjectUrl();
    setFile(null);
    setPassword("");
    setResult(null);
    setError(null);
    setProgress(null);
    setRunning(false);
  };

  const addFile = (files: File[]) => {
    const next = files[0];
    if (!next) return;
    if (!/\.pdf$/i.test(next.name) && next.type !== "application/pdf") {
      setError(
        new ConversionError("unsupported-format", "Choose an encrypted .pdf file."),
      );
      return;
    }
    clearObjectUrl();
    setFile(next);
    setPassword("");
    setResult(null);
    setError(null);
  };

  const run = async () => {
    if (!file) return;
    setError(null);
    setResult(null);
    clearObjectUrl();
    if (!password) {
      setError(
        new ConversionError(
          "invalid-password",
          "Enter the password for this PDF. APOS does not crack or guess passwords.",
        ),
      );
      return;
    }
    setRunning(true);
    setProgress({
      phase: "preparing",
      percent: 1,
      message: "Validating the password locally.",
    });
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const next = await performSecurityOperation(
        "unlock",
        file,
        { password },
        { signal: controller.signal, onProgress: setProgress },
      );
      objectUrlRef.current = next.output.objectUrl;
      setResult(next);
    } catch (cause) {
      setError(toConversionError(cause));
    } finally {
      setPassword("");
      if (!controller.signal.aborted) setRunning(false);
      abortRef.current = null;
    }
  };

  const cancel = () => {
    abortRef.current?.abort();
    setRunning(false);
    setPassword("");
    setProgress((current) =>
      current ? { ...current, phase: "cancelled", message: "Unlocking cancelled." } : null,
    );
  };

  return (
    <ToolShell
      title="Unlock PDF"
      description="Remove encryption from a PDF only when you already know its password. This is authorized decryption, not a password-cracking tool."
      icon="ShieldCheck"
      mode="local-service"
      aside={
        <>
          <Card>
            <h2 className="text-[14px] font-semibold text-text">
              Authorization required
            </h2>
            <ul className="mt-1.5 space-y-1 text-[12px] leading-relaxed text-muted">
              <li>No guessing, brute force or dictionary attacks.</li>
              <li>No external unlock website.</li>
              <li>A wrong password returns a clear error.</li>
              <li>The password clears from the form after processing.</li>
              <li>The output is reopened and must have no encryption.</li>
            </ul>
          </Card>
          <Card className="border-warning/30 bg-warning-soft/40">
            <h2 className="text-[14px] font-semibold text-text">
              Only unlock your own files
            </h2>
            <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
              Removing protection may conflict with the document owner&apos;s
              terms. Confirm you are authorized before exporting.
            </p>
          </Card>
        </>
      }
    >
      {result ? (
        <SecurityResult
          result={result}
          title="Decrypted PDF is ready"
          onReset={reset}
        />
      ) : null}
      {error ? <ConversionErrorPanel error={error} /> : null}
      {running && progress ? (
        <ConversionProgressPanel progress={progress} onCancel={cancel} />
      ) : null}

      {!file ? (
        <ToolStep
          step={1}
          title="Choose an encrypted PDF"
          description="The file is uploaded to and processed by the APOS online conversion service."
        >
          <ConversionDropzone
            accept=".pdf,application/pdf"
            onFiles={addFile}
            disabled={running}
            title="Drop an encrypted PDF"
            hint="PDF only · you must know the password"
            note="No cracking, guessing or external upload."
            icon="ShieldCheck"
            inputLabel="Choose an encrypted PDF"
          />
        </ToolStep>
      ) : (
        <>
          <FileDetails file={file} onReplace={reset} />
          <ToolStep
            step={2}
            title="Enter the document password"
            description="The engine validates the password against the PDF encryption dictionary. Either a valid user or owner password is accepted."
          >
            <PasswordField
              id="unlock-password"
              label="PDF password"
              value={password}
              onChange={setPassword}
              hint="Cleared after the operation, whether it succeeds or fails."
              autoComplete="current-password"
              disabled={running}
            />
            <ConversionNote>
              Owner-password access is reported separately from user-password
              access in the result. The output is rejected if encryption
              remains or page access fails.
            </ConversionNote>
          </ToolStep>
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[14px] font-medium text-text">
                  Decrypt with the known password
                </p>
                <p className="mt-0.5 text-[12.5px] text-muted">
                  Source unchanged · new decrypted PDF
                </p>
              </div>
              <button
                type="button"
                onClick={() => void run()}
                disabled={running || !password}
                className={buttonClasses("primary", "md")}
              >
                <Icon name="ShieldCheck" className="size-4" />
                Unlock PDF
              </button>
            </div>
          </Card>
        </>
      )}
    </ToolShell>
  );
}
