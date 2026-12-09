export interface ApiEndpoint {
  method: "GET" | "POST";
  path: string;
  label: string;
  description: string;
}

import { serviceApiUrl } from "@/lib/service-base";

const ALL_API_ENDPOINTS: ApiEndpoint[] = [
  { method: "GET", path: "/api/health", label: "Health", description: "Local API health and version." },
  { method: "GET", path: "/api/dev/status", label: "Development status", description: "Launcher process registry." },
  { method: "GET", path: "/api/convert/capabilities", label: "Conversion capabilities", description: "Conversion engines and limits." },
  { method: "GET", path: "/api/security/capabilities", label: "Security capabilities", description: "Security engines and limits." },
  { method: "POST", path: "/api/dev/echo", label: "JSON echo", description: "Bounded echo for testing JSON request/response handling." },
];

/**
 * Production builds hide development-only endpoints. The API also returns 404
 * for them when APOS_ENV=production, so this is defence in depth rather than a
 * UI-only restriction.
 */
export const API_ENDPOINTS: ApiEndpoint[] = import.meta.env.DEV
  ? ALL_API_ENDPOINTS
  : ALL_API_ENDPOINTS.filter((endpoint) => !endpoint.path.startsWith("/api/dev/"));

export interface ApiPlaygroundResult {
  status: number;
  statusText: string;
  durationMs: number;
  contentType: string | null;
  body: string;
  truncated: boolean;
}

export async function sendPlaygroundRequest(
  endpoint: ApiEndpoint,
  body: string,
  signal?: AbortSignal,
): Promise<ApiPlaygroundResult> {
  const started = performance.now();
  const headers: Record<string, string> = { Accept: "application/json" };
  let payload: string | undefined;
  if (endpoint.method === "POST") {
    headers["Content-Type"] = "application/json";
    if (body.trim().length === 0) payload = "{}";
    else {
      try {
        JSON.parse(body);
      } catch {
        throw new Error("The request body is not valid JSON.");
      }
      payload = body;
    }
  }
  const response = await fetch(serviceApiUrl(endpoint.path), {
    method: endpoint.method,
    headers,
    body: payload,
    signal,
    cache: "no-store",
    credentials: "same-origin",
  });
  const text = await response.text();
  const truncated = text.length > 200_000;
  return {
    status: response.status,
    statusText: response.statusText,
    durationMs: Math.round(performance.now() - started),
    contentType: response.headers.get("content-type"),
    body: truncated ? `${text.slice(0, 200_000)}\n… truncated …` : text,
    truncated,
  };
}
