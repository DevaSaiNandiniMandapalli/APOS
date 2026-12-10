import { useEffect, type ReactNode } from "react";
import type { ConversionMode } from "@/core/conversion/conversion-types";

/**
 * The full disclosure card and acknowledgment checkbox were removed to keep
 * tool pages lean. Privacy information now lives where it belongs: the tool
 * header meta line ("Online APOS service" / "Browser-local") and the
 * collapsed upload line under the header for service-backed tools.
 *
 * This stub keeps every existing call site stable. Tools that gate their
 * action button on the acknowledgment are unlocked immediately - the
 * collapsed line in the tool header carries the same information without
 * requiring a click.
 */
export function ConversionPrivacyDisclosure({
  mode,
  acknowledged,
  onAcknowledgedChange,
  children,
}: {
  mode: ConversionMode;
  acknowledged?: boolean;
  onAcknowledgedChange?: (acknowledged: boolean) => void;
  children?: ReactNode;
}) {
  useEffect(() => {
    if (mode === "local-service") onAcknowledgedChange?.(true);
  }, [mode, onAcknowledgedChange]);
  void acknowledged;
  void children;
  return null;
}
