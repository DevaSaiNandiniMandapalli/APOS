/**
 * Dormant, provider-independent AI contract.
 *
 * This module deliberately contains no network calls, no provider SDK, no API
 * key handling and no model invocation. It records the policy surface that must
 * be satisfied before any AI runtime is enabled.
 */

export type AiMode = "browser" | "local" | "external";
export type AiTask = "assistant" | "generative-summary" | "document-agent";

export interface AiProviderDescriptor {
  id: string;
  label: string;
  mode: AiMode;
  requiresConsent: boolean;
  maxInputChars: number;
  maxOutputTokens: number;
  status: "disabled" | "configured";
}

export interface AiPolicy {
  runtimeEnabled: boolean;
  defaultMode: "none";
  externalEgressAllowed: boolean;
  consentRequired: boolean;
  allowedProviders: string[];
  tasks: AiTask[];
  maxInputChars: number;
  maxRequestBytes: number;
  timeoutMs: number;
  maxRetries: number;
  rateLimitPerMinute: number;
  costBudgetUsd: number;
  auditContent: false;
}

export interface AiRuntimeStatus {
  enabled: false;
  reason: string;
  policy: AiPolicy;
  providers: AiProviderDescriptor[];
}

export interface AiTextMinimization {
  text: string;
  characters: number;
  truncated: boolean;
}

export class AiRuntimeUnavailableError extends Error {
  readonly code = "ai-runtime-disabled";

  constructor(message = "AI runtime is disabled pending owner approval.") {
    super(message);
    this.name = "AiRuntimeUnavailableError";
  }
}

export const AI_POLICY: AiPolicy = {
  runtimeEnabled: false,
  defaultMode: "none",
  externalEgressAllowed: false,
  consentRequired: true,
  allowedProviders: [],
  tasks: ["assistant", "generative-summary", "document-agent"],
  maxInputChars: 12_000,
  maxRequestBytes: 128 * 1024,
  timeoutMs: 120_000,
  maxRetries: 1,
  rateLimitPerMinute: 20,
  costBudgetUsd: 0,
  auditContent: false,
};

export const AI_PROVIDERS: AiProviderDescriptor[] = [];

export function getAiRuntimeStatus(): AiRuntimeStatus {
  return {
    enabled: false,
    reason:
      "No AI provider, consent policy, key-management design or owner approval is configured. Local extractive summarization remains available; generative AI is not enabled.",
    policy: AI_POLICY,
    providers: [...AI_PROVIDERS],
  };
}

export function validateAiProviderDescriptor(
  provider: AiProviderDescriptor,
): string[] {
  const errors: string[] = [];
  if (!provider.id.trim()) errors.push("Provider id is required.");
  if (!provider.label.trim()) errors.push("Provider label is required.");
  if (!["browser", "local", "external"].includes(provider.mode)) {
    errors.push("Provider mode must be browser, local or external.");
  }
  if (
    !Number.isInteger(provider.maxInputChars) ||
    provider.maxInputChars < 1 ||
    provider.maxInputChars > AI_POLICY.maxInputChars
  ) {
    errors.push(`maxInputChars must be between 1 and ${AI_POLICY.maxInputChars}.`);
  }
  if (!Number.isInteger(provider.maxOutputTokens) || provider.maxOutputTokens < 1) {
    errors.push("maxOutputTokens must be a positive integer.");
  }
  if (provider.mode === "external" && !provider.requiresConsent) {
    errors.push("External providers must require explicit consent.");
  }
  if (provider.mode === "external" && !AI_POLICY.externalEgressAllowed) {
    errors.push("External egress is disabled by the current policy.");
  }
  return errors;
}

export function assertAiRuntimeEnabled(): never {
  throw new AiRuntimeUnavailableError();
}

export function minimizeAiText(
  text: string,
  maxChars = AI_POLICY.maxInputChars,
): AiTextMinimization {
  const normalized = text.replace(/\u0000/g, "").replace(/\r\n/g, "\n").trim();
  const limit = Math.max(1, Math.min(maxChars, AI_POLICY.maxInputChars));
  const truncated = normalized.length > limit;
  const slice = truncated ? normalized.slice(0, limit) : normalized;
  return {
    text: slice,
    characters: slice.length,
    truncated,
  };
}

export function sanitizeAiOutput(text: string): string {
  return text
    .replace(/\u0000/g, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<[^>]+>/g, "")
    .replace(/\r\n/g, "\n")
    .slice(0, 200_000);
}

export const aiRuntimeContract = {
  policy: AI_POLICY,
  providers: AI_PROVIDERS,
  getStatus: getAiRuntimeStatus,
  assertEnabled: assertAiRuntimeEnabled,
};
