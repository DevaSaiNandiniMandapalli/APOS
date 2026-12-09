import {
  ConversionError,
  toConversionError,
} from "@/core/conversion/conversion-errors";
import { CONVERSION_LIMITS } from "@/core/conversion/conversion-limits";
import { safeDownloadName } from "@/core/conversion/download";
import { serviceApiUrl } from "@/lib/service-base";
import type {
  OfficeProgress,
  OfficeResult,
  OfficeTarget,
  OfficeWarning,
} from "./office-types";

const ENDPOINTS: Record<OfficeTarget, string> = {
  "word-to-pdf": "/api/convert/word-to-pdf",
  "excel-to-pdf": "/api/convert/excel-to-pdf",
  "powerpoint-to-pdf": "/api/convert/powerpoint-to-pdf",
};

interface ServerOfficeResponse {
  jobId: string;
  status: "completed";
  mode: "local-service";
  output: { name: string; mimeType: string; size: number };
  downloadUrl: string;
  expiresInSeconds: number;
  durationMs: number;
  warnings: OfficeWarning[];
  summary: Record<string, unknown>;
}

function apiError(payload: unknown): ConversionError {
  const detail = (payload as { detail?: unknown } | null)?.detail;
  if (typeof detail === "string") {
    return new ConversionError("office-render-failed", detail);
  }
  if (detail && typeof detail === "object") {
    const record = detail as {
      code?: string;
      message?: string;
      warnings?: OfficeWarning[];
    };
    return new ConversionError(
      record.code ?? "office-render-failed",
      record.message ?? "The APOS online conversion service rejected the document.",
      undefined,
      Array.isArray(record.warnings) ? record.warnings : [],
    );
  }
  return new ConversionError(
    "office-render-failed",
    "The APOS online conversion service returned an unexpected response.",
  );
}

export async function renderOfficeOnLocalService(
  target: OfficeTarget,
  file: File,
  options: Record<string, unknown>,
  {
    onProgress,
    signal,
  }: {
    onProgress?: (progress: OfficeProgress) => void;
    signal?: AbortSignal;
  } = {},
): Promise<OfficeResult> {
  if (signal?.aborted) {
    throw new ConversionError("cancelled", "The render was cancelled.");
  }
  if (file.size > CONVERSION_LIMITS.localServiceMaxBytes) {
    throw new ConversionError(
      "file-too-large",
      `This file is ${(file.size / (1024 * 1024)).toFixed(1)} MB. The conversion service limit is 50 MB.`,
    );
  }
  const started = performance.now();
  onProgress?.({
    phase: "preparing",
    percent: 2,
    message: "Preparing the local document render.",
  });

  return new Promise<OfficeResult>((resolve, reject) => {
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
    const succeed = (result: OfficeResult) => {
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
      onProgress?.({
        phase: "uploading",
        percent: Math.min(60, 4 + Math.round((event.loaded / event.total) * 56)),
        message: "Sending the document to the APOS online conversion service.",
      });
    };
    xhr.upload.onload = () => {
      onProgress?.({
        phase: "processing",
        percent: 65,
        message: "The APOS online conversion service is rendering the document.",
      });
    };
    xhr.onerror = () =>
      fail(
        new ConversionError(
          "service-unavailable",
          "The APOS conversion service could not be reached.",
          "Please try again in a few minutes.",
        ),
      );
    xhr.ontimeout = () =>
      fail(
        new ConversionError(
          "render-timeout",
          "The local document render took too long and was stopped.",
        ),
      );
    xhr.onabort = () =>
      fail(
        new ConversionError(
          "cancelled",
          "The render was cancelled. The source file is unchanged.",
        ),
      );
    xhr.onload = () => {
      if (xhr.status < 200 || xhr.status >= 300) {
        try {
          fail(apiError(JSON.parse(xhr.responseText)));
        } catch {
          fail(
            new ConversionError(
              "office-render-failed",
              "The APOS online conversion service rejected the document.",
              `HTTP ${xhr.status}`,
            ),
          );
        }
        return;
      }
      let payload: ServerOfficeResponse;
      try {
        payload = JSON.parse(xhr.responseText) as ServerOfficeResponse;
      } catch {
        fail(
          new ConversionError(
            "office-render-failed",
            "The APOS online conversion service returned unreadable data.",
          ),
        );
        return;
      }
      onProgress?.({
        phase: "finalizing",
        percent: 88,
        message: "Downloading the rendered PDF from the APOS conversion service…",
      });
      fetch(serviceApiUrl(payload.downloadUrl), { signal, cache: "no-store" })
        .then(async (response) => {
          if (!response.ok) throw apiError(await response.json().catch(() => null));
          const blob = await response.blob();
          if (blob.size === 0) {
            throw new ConversionError(
              "output-invalid",
              "The conversion service returned an empty output file.",
            );
          }
          const name = safeDownloadName(
            payload.output.name,
            `${target}-output.pdf`,
          );
          onProgress?.({
            phase: "finalizing",
            percent: 100,
            message: "Document render complete.",
          });
          succeed({
            target,
            mode: "local-service",
            output: {
              name,
              mimeType: payload.output.mimeType,
              size: blob.size,
              blob,
              objectUrl: URL.createObjectURL(blob),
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
