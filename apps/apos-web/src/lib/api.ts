/**
 * Client for the local APOS API (FastAPI, 127.0.0.1:8000).
 *
 * The development dashboard must never invent a status. If the API is not
 * reachable we surface that explicitly instead of showing a green badge.
 */

import { serviceApiUrl } from "@/lib/service-base";

export type ProcessState =
  | "running"
  | "starting"
  | "stopped"
  | "error"
  | "blocked"
  | "unknown";

export type HealthState = "ok" | "unreachable" | "unknown";

export interface ProcessStatus {
  id: string;
  projectId: string;
  label: string;
  pid: number | null;
  state: ProcessState;
  health: HealthState;
  port: number | null;
  url: string | null;
  startedAt: string | null;
  logFile: string | null;
  exitCode: number | null;
  note: string | null;
}

export interface ProjectStatus {
  id: string;
  name: string;
  url: string | null;
  port: number | null;
  state: ProcessState;
  health: HealthState;
  processes: ProcessStatus[];
  note: string | null;
}

export interface DevStatus {
  generatedAt: string;
  apiVersion: string;
  statusFileFound: boolean;
  launcherRunning: boolean;
  projects: ProjectStatus[];
  processes: ProcessStatus[];
}

export class ApiUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ApiUnavailableError";
  }
}

async function request<T>(path: string, signal?: AbortSignal): Promise<T> {
  let response: Response;
  try {
    response = await fetch(serviceApiUrl(path), {
      signal,
      headers: { Accept: "application/json" },
    });
  } catch {
    throw new ApiUnavailableError(
      "The APOS service is not responding. Please try again in a few minutes.",
    );
  }
  if (!response.ok) {
    throw new ApiUnavailableError(
      `The APOS service returned an error (HTTP ${response.status}).`,
    );
  }
  return (await response.json()) as T;
}

export function fetchDevStatus(signal?: AbortSignal): Promise<DevStatus> {
  return request<DevStatus>("/api/dev/status", signal);
}

export interface LogTail {
  processId: string;
  logFile: string;
  lines: string[];
}

export function fetchLogTail(
  processId: string,
  lines = 200,
  signal?: AbortSignal,
): Promise<LogTail> {
  return request<LogTail>(
    `/api/dev/logs/${encodeURIComponent(processId)}?lines=${lines}`,
    signal,
  );
}

export function fetchApiHealth(
  signal?: AbortSignal,
): Promise<{ status: string; service: string; version: string }> {
  return request("/api/health", signal);
}
