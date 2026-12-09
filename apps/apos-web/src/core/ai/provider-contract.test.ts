import { describe, expect, it, vi } from "vitest";
import {
  AI_POLICY,
  AiRuntimeUnavailableError,
  assertAiRuntimeEnabled,
  getAiRuntimeStatus,
  minimizeAiText,
  sanitizeAiOutput,
  validateAiProviderDescriptor,
} from "./provider-contract";

describe("AI runtime policy", () => {
  it("is disabled with no providers and no external egress", () => {
    const status = getAiRuntimeStatus();
    expect(status.enabled).toBe(false);
    expect(status.providers).toEqual([]);
    expect(status.policy.defaultMode).toBe("none");
    expect(status.policy.externalEgressAllowed).toBe(false);
    expect(status.policy.consentRequired).toBe(true);
    expect(status.policy.auditContent).toBe(false);
    expect(status.reason).toMatch(/owner approval/i);
  });

  it("fails closed without making any network request", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    expect(() => assertAiRuntimeEnabled()).toThrow(AiRuntimeUnavailableError);
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});

describe("AI provider descriptor validation", () => {
  it("rejects external providers without consent and under disabled egress", () => {
    const errors = validateAiProviderDescriptor({
      id: "candidate",
      label: "Candidate",
      mode: "external",
      requiresConsent: false,
      maxInputChars: 10_000,
      maxOutputTokens: 1_000,
      status: "configured",
    });
    expect(errors.some((error) => /explicit consent/i.test(error))).toBe(true);
    expect(errors.some((error) => /egress is disabled/i.test(error))).toBe(true);
  });

  it("rejects invalid limits and accepts a local descriptor", () => {
    expect(
      validateAiProviderDescriptor({
        id: "local",
        label: "Local",
        mode: "local",
        requiresConsent: true,
        maxInputChars: 0,
        maxOutputTokens: 0,
        status: "configured",
      }),
    ).toHaveLength(2);
    expect(
      validateAiProviderDescriptor({
        id: "local",
        label: "Local",
        mode: "local",
        requiresConsent: true,
        maxInputChars: 8_000,
        maxOutputTokens: 1_000,
        status: "configured",
      }),
    ).toEqual([]);
  });
});

describe("AI text handling", () => {
  it("normalizes and caps input without exceeding policy", () => {
    const value = "a\r\n".repeat(10_000);
    const minimized = minimizeAiText(value, 20_000);
    expect(minimized.characters).toBe(AI_POLICY.maxInputChars);
    expect(minimized.truncated).toBe(true);
  });

  it("removes scripts, tags and NULs from output", () => {
    expect(
      sanitizeAiOutput("<script>alert(1)</script><b>Hello</b>\u0000 world"),
    ).toBe("Hello world");
  });
});
