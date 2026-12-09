import { useRef, useState, type DragEvent } from "react";
import { cn } from "@/lib/cn";
import { Icon } from "@/components/ui/Icon";

interface ConversionDropzoneProps {
  accept: string;
  onFiles: (files: File[]) => void;
  multiple?: boolean;
  disabled?: boolean;
  title: string;
  hint: string;
  note?: string;
  icon?: string;
  inputLabel?: string;
}

export function ConversionDropzone({
  accept,
  onFiles,
  multiple = false,
  disabled = false,
  title,
  hint,
  note,
  icon = "Upload",
  inputLabel,
}: ConversionDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [dragDepth, setDragDepth] = useState(0);

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    onFiles(Array.from(files));
    if (inputRef.current) inputRef.current.value = "";
  };

  const onDragEnter = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragDepth((depth) => depth + 1);
    setDragging(true);
  };
  const onDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragDepth((depth) => Math.max(0, depth - 1));
    if (dragDepth <= 1) setDragging(false);
  };
  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    setDragDepth(0);
    if (disabled) return;
    handleFiles(event.dataTransfer.files);
  };

  return (
    <div
      onDragEnter={onDragEnter}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className={cn(
        "relative rounded-[12px] border-2 border-dashed border-border bg-surface-2 px-4 py-7 text-center transition-colors sm:px-6 sm:py-9",
        dragging && "border-accent bg-accent-soft/40",
        disabled && "opacity-60",
      )}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        onChange={(event) => handleFiles(event.target.files)}
        className="absolute inset-0 z-10 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
        aria-label={inputLabel ?? (multiple ? "Choose files" : "Choose a file")}
      />
      <span className="mx-auto flex size-11 items-center justify-center rounded-[10px] border border-border bg-surface text-muted">
        <Icon name={icon} className="size-5" />
      </span>
      <p className="mt-3 text-[14px] font-semibold text-text">{title}</p>
      <p className="mt-1 text-[12.5px] text-muted">{hint}</p>
      {note ? <p className="mt-3 text-[11px] text-faint">{note}</p> : null}
    </div>
  );
}
