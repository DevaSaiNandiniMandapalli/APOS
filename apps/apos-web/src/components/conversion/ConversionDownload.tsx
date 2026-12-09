import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Icon } from "@/components/ui/Icon";
import { buttonClasses } from "@/components/ui/Button";
import { formatBytes } from "@/core/engine/processing-limits";
import { downloadBytes } from "@/core/conversion/download";
import type { ConversionOutput } from "@/core/conversion/conversion-types";

export function ConversionDownload({
  output,
  onReset,
  title = "Conversion complete",
}: {
  output: ConversionOutput;
  onReset?: () => void;
  title?: string;
}) {
  const extension = output.name.split(".").pop()?.toUpperCase() ?? "FILE";
  return (
    <Card>
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-[8px] bg-success-soft text-success">
          <Icon name="Check" className="size-[18px]" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[15px] font-semibold text-text">{title}</h2>
            <Badge tone="success">Generated</Badge>
            <Badge tone="neutral">{extension}</Badge>
          </div>
          <p className="mt-0.5 break-words text-[13px] text-muted">
            {output.name} · {formatBytes(output.size)}. The original file was not
            changed.
          </p>

          {output.previews && output.previews.length > 0 ? (
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {output.previews.map((preview) => (
                <figure
                  key={preview.name}
                  className="overflow-hidden rounded-[7px] border border-border bg-surface-2"
                >
                  <img
                    src={preview.url}
                    alt={`Rendered page ${preview.pageNumber}`}
                    className="block h-28 w-full object-contain"
                    loading="lazy"
                  />
                  <figcaption className="truncate border-t border-border bg-surface px-1.5 py-1 text-[11px] text-faint">
                    {preview.name}
                  </figcaption>
                </figure>
              ))}
            </div>
          ) : null}

          {output.files && output.files.length > 0 ? (
            <ul className="mt-3 max-h-64 divide-y divide-border overflow-y-auto rounded-[8px] border border-border">
              {output.files.map((file) => (
                <li
                  key={file.name}
                  className="flex flex-wrap items-center gap-2 px-3 py-2"
                >
                  <Icon name="FileImage" className="size-4 shrink-0 text-muted" />
                  <span className="min-w-0 flex-1 truncate text-[13px] text-text">
                    {file.name}
                  </span>
                  <span className="text-[11.5px] text-faint">
                    {formatBytes(file.size)}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      downloadBytes(file.bytes, file.name, file.mimeType)
                    }
                    className={buttonClasses(
                      "secondary",
                      "sm",
                      "h-7 px-2 text-[12px]",
                    )}
                  >
                    Download
                  </button>
                </li>
              ))}
            </ul>
          ) : null}

          <div className="mt-3 flex flex-wrap items-center gap-2">
            {output.objectUrl ? (
              <a
                href={output.objectUrl}
                download={output.name}
                className={buttonClasses("primary", "sm")}
              >
                <Icon name="Download" className="size-3.5" />
                Download file
              </a>
            ) : output.bytes ? (
              <button
                type="button"
                onClick={() =>
                  downloadBytes(output.bytes!, output.name, output.mimeType)
                }
                className={buttonClasses("primary", "sm")}
              >
                <Icon name="Download" className="size-3.5" />
                Download file
              </button>
            ) : null}
            {output.archive ? (
              <button
                type="button"
                onClick={() =>
                  downloadBytes(
                    output.archive!.bytes,
                    output.archive!.name,
                    output.archive!.mimeType,
                  )
                }
                className={buttonClasses("secondary", "sm")}
              >
                <Icon name="Archive" className="size-3.5" />
                Download ZIP
              </button>
            ) : null}
            {onReset ? (
              <button
                type="button"
                onClick={onReset}
                className={buttonClasses("ghost", "sm")}
              >
                Convert another
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </Card>
  );
}
