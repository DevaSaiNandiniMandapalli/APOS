import { useId, type ReactNode } from "react";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import type { ConversionMode } from "@/core/conversion/conversion-types";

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
  const id = useId();
  const local = mode === "local-service";
  return (
    <Card
      className={
        local ? "border-warning/30 bg-warning-soft/40" : "bg-surface-2"
      }
    >
      <div className="flex items-start gap-2.5">
        <Icon
          name={local ? "Server" : "ShieldCheck"}
          className={
            local
              ? "mt-0.5 size-4 shrink-0 text-warning"
              : "mt-0.5 size-4 shrink-0 text-success"
          }
        />
        <div className="min-w-0 flex-1">
          <h2 className="text-[13px] font-semibold text-text">
            {local ? "Local APOS service processing" : "Browser-local processing"}
          </h2>
          <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
            {local
              ? "The selected file is sent to the APOS service running on this computer at 127.0.0.1:8000. It is not sent to an external server or online converter. The service writes the file to an isolated temporary job directory and deletes it after download or when the ten-minute token expires."
              : "The selected file remains inside this browser tab. No document bytes are sent to a server. Output is created locally and downloaded directly."}
          </p>
          {children}
          {local && onAcknowledgedChange ? (
            <label
              htmlFor={id}
              className="mt-2.5 flex cursor-pointer items-start gap-2 rounded-[7px] border border-warning/25 bg-surface/70 px-2.5 py-2"
            >
              <input
                id={id}
                type="checkbox"
                checked={Boolean(acknowledged)}
                onChange={(event) => onAcknowledgedChange(event.target.checked)}
                className="mt-0.5 size-4 accent-[var(--color-accent)]"
              />
              <span className="text-[11.5px] leading-relaxed text-muted">
                I understand this conversion uses the local APOS service on this
                computer.
              </span>
            </label>
          ) : null}
        </div>
      </div>
    </Card>
  );
}
