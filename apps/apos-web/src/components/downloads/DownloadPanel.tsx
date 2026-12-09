import { useMemo } from "react";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { Badge } from "@/components/ui/Badge";
import { buttonClasses } from "@/components/ui/Button";
import type { ProcessedArchive, ProcessedFile } from "@/core/engine/engine-adapter";
import { formatBytes } from "@/core/engine/processing-limits";

function downloadBytes(bytes: Uint8Array, name: string, mimeType: string) {
  const blob = new Blob([bytes as BlobPart], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function DownloadPanel({
  files,
  archive,
  onReset,
  title = "Your PDF is ready",
}: {
  files: ProcessedFile[];
  archive?: ProcessedArchive;
  onReset?: () => void;
  title?: string;
}) {
  const totalBytes = useMemo(
    () => files.reduce((sum, file) => sum + file.bytes.byteLength, 0),
    [files],
  );

  return (
    <Card>
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-[8px] bg-success-soft text-success">
          <Icon name="Check" className="size-[18px]" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[14px] font-semibold text-text">{title}</h2>
            <Badge tone="success">Generated</Badge>
          </div>
          <p className="mt-0.5 text-[12px] text-muted">
            {files.length} PDF{files.length === 1 ? "" : "s"} ·{" "}
            {formatBytes(totalBytes)} total. The original file was not changed.
          </p>

          <ul className="mt-3 divide-y divide-border rounded-[8px] border border-border">
            {files.map((file) => (
              <li
                key={file.name}
                className="flex flex-wrap items-center gap-2 px-3 py-2"
              >
                <Icon name="FileText" className="size-4 shrink-0 text-muted" />
                <span className="min-w-0 flex-1 truncate text-[12.5px] text-text">
                  {file.name}
                </span>
                <span className="text-[11px] text-faint">
                  {formatBytes(file.bytes.byteLength)}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    downloadBytes(file.bytes, file.name, file.mimeType)
                  }
                  className={buttonClasses("secondary", "sm", "h-7 px-2 text-[11.5px]")}
                >
                  Download
                </button>
              </li>
            ))}
          </ul>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            {archive ? (
              <button
                type="button"
                onClick={() =>
                  downloadBytes(archive.bytes, archive.name, archive.mimeType)
                }
                className={buttonClasses("primary", "sm")}
              >
                <Icon name="Archive" className="size-3.5" />
                Download all as ZIP
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  downloadBytes(
                    files[0].bytes,
                    files[0].name,
                    files[0].mimeType,
                  )
                }
                className={buttonClasses("primary", "sm")}
              >
                <Icon name="Download" className="size-3.5" />
                Download PDF
              </button>
            )}
            {onReset ? (
              <button
                type="button"
                onClick={onReset}
                className={buttonClasses("ghost", "sm")}
              >
                Process another
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </Card>
  );
}
