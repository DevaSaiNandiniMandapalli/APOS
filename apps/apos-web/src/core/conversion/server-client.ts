import {
  ConversionError,
  toConversionError,
} from "./conversion-errors";
import type {
  ConversionCapabilities,
  ConversionTarget,
  ConversionWarning,
  ServerConversionResponse,
} from "./conversion-types";
import {
  CONVERSION_LIMITS,
} from "./conversion-limits";
import { safeDownloadName } from "./download";
import { serviceApiUrl } from "@/lib/service-base";

const ENDPOINTS: Record<
  "pdf-to-word" | "pdf-to-excel" | "pdf-to-powerpoint" | "office-to-pdf",
  string
> = {
  "pdf-to-word": "/api/convert/pdf-to-word",
  "pdf-to-excel": "/api/convert/pdf-to-excel",
  "pdf-to-powerpoint": "/api/convert/pdf-to-powerpoint",
  "office-to-pdf": "/api/convert/office-to-pdf",
};

export interface LocalServiceResult {
  target: ConversionTarget;
  mode: "local-service";
  output: {
    name: string;
    mimeType: string;
    size: number;
    blob: Blob;
    objectUrl: string;
  };
  warnings: ConversionWarning[];
  summary: Record<string, unknown>;
  durationMs: number;
  serverDurationMs: number;
}

export type LocalServiceProgress = (progress: {
  phase: "preparing" | "uploading" | "processing" | "finalizing";
  percent: number;
  message: string;
}) => void;

function apiError(payload: unknown): ConversionError {
  const detail = (payload as { detail?: unknown } | null)?.detail;
  if (typeof detail === "string") {
    return new ConversionError("conversion-failed", detail);
  }
  if (detail && typeof detail === "object") {
    const record = detail as {
      code?: string;
      message?: string;
      warnings?: ConversionWarning[];
    };
    return new ConversionError(
      record.code ?? "conversion-failed",
      record.message ?? "The local conversion service rejected the request.",
      undefined,
      Array.isArray(record.warnings) ? record.warnings : [],
    );
  }
  return new ConversionError(
    "conversion-failed",
    "The local conversion service returned an unexpected response.",
  );
}

export async function fetchConversionCapabilities(
  signal?: AbortSignal,
): Promise<ConversionCapabilities> {
  let response: Response;
  try {
    response = await fetch(serviceApiUrl("/api/convert/capabilities"), {
      signal,
      cache: "no-store",
    });
  } catch (error) {
    if (signal?.aborted) {
      throw new ConversionError("cancelled", "The request was cancelled.");
    }
    throw new ConversionError(
      "service-unavailable",
      "The local APOS conversion service is not running.",
      "Start it with `npm run dev:api`, then reopen this tool.",
    );
  }
  if (!response.ok) {
    throw new ConversionError(
      "service-unavailable",
      "The local APOS conversion service did not return its capabilities.",
      `HTTP ${response.status}`,
    );
  }
  return (await response.json()) as ConversionCapabilities;
}

/**
 * Upload a document to the APOS service running on this machine.
 *
 * This never talks to an external origin. The XHR upload progress is real; the
 * conversion stage is reported as an explicit local-service stage rather than
 * pretending to know a server-side percentage.
 */
export async function convertOnLocalService(
  target: keyof typeof ENDPOINTS,
  file: File,
  options: Record<string, unknown>,
  {
    onProgress,
    signal,
  }: {
    onProgress?: LocalServiceProgress;
    signal?: AbortSignal;
  } = {},
): Promise<LocalServiceResult> {
  if (signal?.aborted) {
    throw new ConversionError("cancelled", "Conversion was cancelled.");
  }
  if (file.size > CONVERSION_LIMITS.localServiceMaxBytes) {
    throw new ConversionError(
      "file-too-large",
      `This file is ${(file.size / (1024 * 1024)).toFixed(1)} MB. The local service limit is 50 MB.`,
    );
  }

  const started = performance.now();
  onProgress?.({
    phase: "preparing",
    percent: 2,
    message: "Preparing the upload to the APOS online conversion service…",
  });

  return new Promise<LocalServiceResult>((resolve, reject) => {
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
    const succeed = (result: LocalServiceResult) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(result);
    };

    xhr.open("POST", serviceApiUrl(ENDPOINTS[target]), true);
    xhr.timeout = (CONVERSION_LIMITS.localServiceTimeoutSeconds + 60) * 1000;
    xhr.setRequestHeader("Accept", "application/json");

    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable) return;
      const percent = 4 + Math.round((event.loaded / event.total) * 56);
      onProgress?.({
        phase: "uploading",
        percent: Math.min(60, percent),
        message: "Sending the file to the APOS online conversion service…",
      });
    };
    xhr.upload.onload = () => {
      onProgress?.({
        phase: "processing",
        percent: 65,
        message: "The APOS online conversion service is converting the document…",
      });
    };

    xhr.onerror = () =>
      fail(
        new ConversionError(
          "service-unavailable",
          "The local APOS conversion service could not be reached.",
          "Confirm that the service is running on 127.0.0.1:8000.",
        ),
      );
    xhr.ontimeout = () =>
      fail(
        new ConversionError(
          "conversion-timeout",
          "The local conversion took too long and was stopped.",
        ),
      );
    xhr.onabort = () =>
      fail(
        new ConversionError(
          "cancelled",
          "Conversion was cancelled. The source file is unchanged.",
        ),
      );
    xhr.onload = () => {
      if (xhr.status < 200 || xhr.status >= 300) {
        try {
          fail(apiError(JSON.parse(xhr.responseText)));
        } catch {
          fail(
            new ConversionError(
              "conversion-failed",
              "The local conversion service rejected the request.",
              `HTTP ${xhr.status}`,
            ),
          );
        }
        return;
      }
      let payload: ServerConversionResponse;
      try {
        payload = JSON.parse(xhr.responseText) as ServerConversionResponse;
      } catch {
        fail(
          new ConversionError(
            "conversion-failed",
            "The local conversion service returned unreadable data.",
          ),
        );
        return;
      }

      onProgress?.({
        phase: "finalizing",
        percent: 88,
        message: "Downloading the converted file from the local service…",
      });

      fetch(serviceApiUrl(payload.downloadUrl), { signal, cache: "no-store" })
        .then(async (response) => {
          if (!response.ok) {
            let body: unknown = null;
            try {
              body = await response.json();
            } catch {
              body = null;
            }
            throw apiError(body);
          }
          const blob = await response.blob();
          if (blob.size === 0) {
            throw new ConversionError(
              "output-invalid",
              "The local service returned an empty output file.",
            );
          }
          const name = safeDownloadName(
            payload.output.name,
            `converted-${target}`,
          );
          const objectUrl = URL.createObjectURL(blob);
          onProgress?.({
            phase: "finalizing",
            percent: 100,
            message: "Conversion complete.",
          });
          succeed({
            target,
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
    form.append("options", JSON.stringify(options));
    xhr.send(form);
  });
}
