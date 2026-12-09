import {
  ConversionError,
  toConversionError,
} from "@/core/conversion/conversion-errors";
import { CONVERSION_LIMITS } from "@/core/conversion/conversion-limits";
import { safeDownloadName } from "@/core/conversion/download";
import { serviceApiUrl } from "@/lib/service-base";
import type {
  CertificateInspection,
  SecurityOperation,
  SecurityOperationResult,
  SecurityProgressListener,
  SecurityWarning,
  SignatureVerification,
} from "./security-types";

const ENDPOINTS: Record<SecurityOperation, string> = {
  protect: "/api/security/protect",
  unlock: "/api/security/unlock",
  sign: "/api/security/sign",
  repair: "/api/security/repair",
  optimize: "/api/security/optimize",
  flatten: "/api/security/flatten",
};

const OPERATION_LABELS: Record<SecurityOperation, string> = {
  protect: "Protection",
  unlock: "Unlocking",
  sign: "Signing",
  repair: "Repair",
  optimize: "Optimization",
  flatten: "Flattening",
};

interface ServerSecurityResponse {
  jobId: string;
  status: "completed";
  mode: "local-service";
  output: { name: string; mimeType: string; size: number };
  downloadUrl: string;
  expiresInSeconds: number;
  durationMs: number;
  warnings: SecurityWarning[];
  summary: Record<string, unknown>;
}

export function apiError(payload: unknown): ConversionError {
  const detail = (payload as { detail?: unknown } | null)?.detail;
  if (typeof detail === "string") {
    return new ConversionError("security-failed", detail);
  }
  if (detail && typeof detail === "object") {
    const record = detail as {
      code?: string;
      message?: string;
      warnings?: SecurityWarning[];
    };
    return new ConversionError(
      record.code ?? "security-failed",
      record.message ?? "The local APOS security service rejected the request.",
      undefined,
      Array.isArray(record.warnings) ? record.warnings : [],
    );
  }
  return new ConversionError(
    "security-failed",
    "The local APOS security service returned an unexpected response.",
  );
}

async function readError(response: Response): Promise<ConversionError> {
  try {
    return apiError(await response.json());
  } catch {
    return new ConversionError(
      "security-failed",
      "The local APOS security service rejected the request.",
      `HTTP ${response.status}`,
    );
  }
}

/**
 * Run one bounded security operation on the APOS online conversion service.
 * Password values travel only in the request body and are never placed in a
 * URL, browser storage or log.
 */
export async function performSecurityOperation(
  operation: SecurityOperation,
  file: File,
  options: Record<string, unknown>,
  {
    certificate,
    onProgress,
    signal,
  }: {
    certificate?: File | null;
    onProgress?: SecurityProgressListener;
    signal?: AbortSignal;
  } = {},
): Promise<SecurityOperationResult> {
  if (signal?.aborted) {
    throw new ConversionError("cancelled", "The operation was cancelled.");
  }
  if (file.size > CONVERSION_LIMITS.localServiceMaxBytes) {
    throw new ConversionError(
      "file-too-large",
      `This file is ${(file.size / (1024 * 1024)).toFixed(1)} MB. The local service limit is 50 MB.`,
    );
  }
  if (operation === "sign" && !certificate) {
    throw new ConversionError(
      "missing-certificate",
      "Choose a PKCS#12/PFX signing certificate.",
    );
  }

  const label = OPERATION_LABELS[operation];
  const started = performance.now();
  onProgress?.({
    phase: "preparing",
    percent: 2,
    message: `Preparing the local ${label.toLowerCase()} request.`,
  });

  return new Promise<SecurityOperationResult>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let settled = false;
    let abortListener: (() => void) | null = null;

    const cleanup = () => {
      if (abortListener) signal?.removeEventListener("abort", abortListener);
    };
    const fail = (error: unknown) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(toConversionError(error));
    };
    const succeed = (result: SecurityOperationResult) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(result);
    };

    xhr.open("POST", serviceApiUrl(ENDPOINTS[operation]), true);
    xhr.timeout = (CONVERSION_LIMITS.localServiceTimeoutSeconds + 60) * 1000;
    xhr.setRequestHeader("Accept", "application/json");

    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable) return;
      const percent = 4 + Math.round((event.loaded / event.total) * 56);
      onProgress?.({
        phase: "uploading",
        percent: Math.min(60, percent),
        message: `Sending the file to the APOS online conversion service.`,
      });
    };
    xhr.upload.onload = () => {
      onProgress?.({
        phase: "processing",
        percent: 65,
        message: `The APOS online conversion service is performing ${label.toLowerCase()}.`,
      });
    };

    xhr.onerror = () =>
      fail(
        new ConversionError(
          "service-unavailable",
          "The local APOS security service could not be reached.",
          "Start it with `npm run dev:api`, then retry.",
        ),
      );
    xhr.ontimeout = () =>
      fail(
        new ConversionError(
          "security-timeout",
          `The local ${label.toLowerCase()} operation took too long and was stopped.`,
        ),
      );
    xhr.onabort = () =>
      fail(
        new ConversionError(
          "cancelled",
          `${label} was cancelled. The source file is unchanged.`,
        ),
      );
    xhr.onload = () => {
      if (xhr.status < 200 || xhr.status >= 300) {
        try {
          fail(apiError(JSON.parse(xhr.responseText)));
        } catch {
          fail(
            new ConversionError(
              "security-failed",
              "The local APOS security service rejected the request.",
              `HTTP ${xhr.status}`,
            ),
          );
        }
        return;
      }
      let payload: ServerSecurityResponse;
      try {
        payload = JSON.parse(xhr.responseText) as ServerSecurityResponse;
      } catch {
        fail(
          new ConversionError(
            "security-failed",
            "The local APOS security service returned unreadable data.",
          ),
        );
        return;
      }

      onProgress?.({
        phase: "finalizing",
        percent: 88,
        message: "Downloading the processed file from the local service.",
      });

      fetch(serviceApiUrl(payload.downloadUrl), { signal, cache: "no-store" })
        .then(async (response) => {
          if (!response.ok) throw await readError(response);
          const blob = await response.blob();
          if (blob.size === 0) {
            throw new ConversionError(
              "output-invalid",
              "The local service returned an empty output file.",
            );
          }
          const name = safeDownloadName(
            payload.output.name,
            `${operation}-document.pdf`,
          );
          const objectUrl = URL.createObjectURL(blob);
          onProgress?.({
            phase: "finalizing",
            percent: 100,
            message: `${label} complete.`,
          });
          succeed({
            operation,
            mode: "local-service",
            output: {
              name,
              mimeType: payload.output.mimeType,
              size: blob.size,
              blob,
              objectUrl,
            },
            warnings: payload.warnings ?? [],
            summary: payload.summary ?? {},
            durationMs: Math.round(performance.now() - started),
            serverDurationMs: payload.durationMs,
          });
        })
        .catch((error) => fail(toConversionError(error)));
    };

    abortListener = () => xhr.abort();
    signal?.addEventListener("abort", abortListener, { once: true });

    const form = new FormData();
    form.append("file", file, file.name);
    if (certificate) form.append("certificate", certificate, certificate.name);
    form.append("options", JSON.stringify(options));
    xhr.send(form);
  });
}

export async function inspectCertificate(
  certificate: File,
  password: string,
  signal?: AbortSignal,
): Promise<CertificateInspection> {
  const form = new FormData();
  form.append("certificate", certificate, certificate.name);
  form.append(
    "options",
    JSON.stringify({ certificate_password: password }),
  );
  let response: Response;
  try {
    response = await fetch(serviceApiUrl("/api/security/certificate-info"), {
      method: "POST",
      body: form,
      signal,
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
  } catch (error) {
    if (signal?.aborted) {
      throw new ConversionError("cancelled", "Certificate inspection was cancelled.");
    }
    throw new ConversionError(
      "service-unavailable",
      "The local APOS security service is not running.",
      "Start it with `npm run dev:api`, then retry.",
    );
  }
  if (!response.ok) throw await readError(response);
  return (await response.json()) as CertificateInspection;
}

export async function verifyPdfSignatures(
  file: File,
  signal?: AbortSignal,
): Promise<SignatureVerification> {
  const form = new FormData();
  form.append("file", file, file.name);
  let response: Response;
  try {
    response = await fetch(serviceApiUrl("/api/security/verify-signature"), {
      method: "POST",
      body: form,
      signal,
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
  } catch (error) {
    if (signal?.aborted) {
      throw new ConversionError("cancelled", "Signature verification was cancelled.");
    }
    throw new ConversionError(
      "service-unavailable",
      "The local APOS security service is not running.",
      "Start it with `npm run dev:api`, then retry.",
    );
  }
  if (!response.ok) throw await readError(response);
  return (await response.json()) as SignatureVerification;
}
