import { useEffect, useRef, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Icon } from "@/components/ui/Icon";
import { buttonClasses } from "@/components/ui/Button";
import { ToolShell } from "@/components/processing/ToolShell";
import { ConversionDropzone } from "@/components/conversion/ConversionDropzone";
import { formatBytes } from "@/core/engine/processing-limits";
import {
  chatFileKind,
  parseChatIntent,
  type ChatFileKind,
} from "@/core/ai-chat/intent";
import {
  executeChatIntent,
  kindLabel,
  type ChatOutputFile,
  type ChatRunResult,
} from "@/core/ai-chat/execute";

interface ChatOutput {
  name: string;
  size: number;
  objectUrl: string;
}

interface ChatMessage {
  id: number;
  role: "user" | "assistant";
  text: string;
  files?: Array<{ name: string; size: number; kind: ChatFileKind }>;
  operation?: string;
  outputs?: ChatOutput[];
  summary?: string;
  warnings?: string[];
  serviceUsed?: boolean;
  running?: boolean;
}

const SUGGESTIONS = [
  "Convert to PDF",
  "PDF to Word",
  "Merge these",
  "Split every page",
  "Extract pages 1-3",
  "Rotate 90 degrees",
  "Compress",
  "Help",
];

const HELP_TEXT = [
  "Here is what I can run - all real APOS engines, no simulation:",
  "",
  "Convert:",
  '• "Convert to PDF" - Word, Excel, PowerPoint, images, TXT, Markdown, HTML',
  '• "PDF to Word" / "PDF to Excel" / "PDF to PowerPoint" - editable Office files',
  '• "PDF to JPG" / "PDF to PNG" - render pages as images',
  '• "Convert to PNG/WEBP" - image format conversion',
  "",
  "Organize (PDF):",
  '• "Merge these" - join two or more PDFs',
  '• "Split every page" or "Split every 5 pages"',
  '• "Extract pages 2-4"',
  '• "Rotate 90 degrees" / 180 / 270',
  '• "Compress" - light, balanced or maximum',
  "",
  "Attach one or more files, then type the command. Conversions run in your",
  "browser where possible; Office and PDF-to-Office conversions use the local",
  "APOS online conversion service (disclosed per run).",
].join("\n");

function downloadOutputs(outputs: ChatOutputFile[]): ChatOutput[] {
  return outputs.map((output) => {
    const blob = new Blob([output.bytes as BlobPart], { type: output.mimeType });
    return {
      name: output.name,
      size: blob.size,
      objectUrl: URL.createObjectURL(blob),
    };
  });
}

export function ChatConvertTool() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [attachments, setAttachments] = useState<File[]>([]);
  const [draft, setDraft] = useState("");
  const [running, setRunning] = useState(false);
  const nextIdRef = useRef(1);
  const objectUrlsRef = useRef<string[]>([]);
  const listEndRef = useRef<HTMLDivElement | null>(null);
  const attachInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(
    () => () => {
      for (const url of objectUrlsRef.current) URL.revokeObjectURL(url);
    },
    [],
  );

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ block: "end" });
  }, [messages, running]);

  const trackUrls = (outputs: ChatOutput[]) => {
    for (const output of outputs) objectUrlsRef.current.push(output.objectUrl);
  };

  const pushMessage = (message: Omit<ChatMessage, "id">) => {
    const id = nextIdRef.current;
    nextIdRef.current += 1;
    setMessages((current) => [...current, { ...message, id }]);
    return id;
  };

  const patchMessage = (id: number, patch: Partial<ChatMessage>) => {
    setMessages((current) =>
      current.map((message) => (message.id === id ? { ...message, ...patch } : message)),
    );
  };

  const addFiles = (files: File[]) => {
    if (files.length === 0) return;
    setAttachments((current) => [...current, ...files]);
  };

  const clearAttachments = () => setAttachments([]);

  const send = (rawText: string) => {
    const text = rawText.trim();
    if ((!text && attachments.length === 0) || running) return;
    const files = attachments;
    const fileDescriptions = files.map((file) => ({
      name: file.name,
      size: file.size,
      kind: chatFileKind(file.name, file.type),
    }));
    setDraft("");
    setAttachments([]);
    pushMessage({ role: "user", text: text || "(files attached)", files: fileDescriptions });

    const intent = parseChatIntent(
      text,
      fileDescriptions.map(({ name, kind }) => ({ name, kind })),
    );

    if (intent.kind === "help") {
      pushMessage({ role: "assistant", text: HELP_TEXT });
      return;
    }
    if (intent.kind === "unknown") {
      pushMessage({ role: "assistant", text: intent.reason });
      return;
    }

    const pendingId = pushMessage({
      role: "assistant",
      text: "",
      running: true,
      operation:
        intent.kind === "convert"
          ? `Convert to ${intent.target.toUpperCase()}`
          : intent.kind.charAt(0).toUpperCase() + intent.kind.slice(1),
    });
    setRunning(true);
    void (async () => {
      try {
        const result: ChatRunResult = await executeChatIntent(intent, files);
        const outputs = downloadOutputs(result.outputs);
        trackUrls(outputs);
        patchMessage(pendingId, {
          running: false,
          text: `Done - ${result.operation.toLowerCase()} completed.`,
          outputs,
          summary: result.summary,
          warnings: result.warnings.length > 0 ? result.warnings : undefined,
          serviceUsed: result.serviceUsed,
        });
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "The operation failed for an unknown reason.";
        patchMessage(pendingId, {
          running: false,
          text: `That did not go through: ${message}`,
        });
      } finally {
        setRunning(false);
      }
    })();
  };

  const reset = () => {
    for (const url of objectUrlsRef.current) URL.revokeObjectURL(url);
    objectUrlsRef.current = [];
    setMessages([]);
    setAttachments([]);
    setDraft("");
    setRunning(false);
  };

  const attachmentSummary = (kind: ChatFileKind, count: number, single: boolean) => {
    const label = kindLabel(kind);
    return single ? label : `${count}× ${label}`;
  };

  return (
    <ToolShell
      title="Chat Convert"
      description="Attach files and type what you need - conversions run through the real APOS engines."
      icon="MessageSquareText"
      mode="hybrid"
      limits={
        <>
          A rule-based command parser runs in this browser tab - not a generative
          AI model. Unsupported requests are refused honestly. Office and
          PDF-to-Office conversions are processed by the APOS online conversion service on
          this computer.
        </>
      }
      aside={
        <>
          <Card>
            <h2 className="text-[14px] font-semibold text-text">How it works</h2>
            <ul className="mt-1.5 space-y-1 text-[12px] leading-relaxed text-muted">
              <li>1. Attach files (drag & drop or the paperclip).</li>
              <li>2. Type a command like "convert this to PDF".</li>
              <li>3. The parser maps it to a real engine and runs it.</li>
              <li>4. Download each result right in the chat.</li>
            </ul>
          </Card>
          <Card className="border-warning/30 bg-warning-soft/40">
            <h2 className="text-[14px] font-semibold text-text">Honest by design</h2>
            <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
              This is a local command parser wired to the same verified engines as
              the individual tools - not a language model. Commands it cannot
              execute are refused with an explanation instead of a fake answer.
            </p>
          </Card>
        </>
      }
    >
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-[14px] font-semibold text-text">Conversation</h2>
            <Badge tone="accent">Local parser</Badge>
            <Badge tone="neutral">Real engines</Badge>
          </div>
          {messages.length > 0 ? (
            <button type="button" onClick={reset} className={buttonClasses("secondary", "sm")}>
              <Icon name="Trash2" className="size-3.5" />
              Clear chat
            </button>
          ) : null}
        </div>

        <div className="mt-3 max-h-[26rem] min-h-40 space-y-3 overflow-y-auto rounded-[7px] bg-surface-2 p-3">
          {messages.length === 0 ? (
            <div className="flex h-32 flex-col items-center justify-center gap-1.5 text-center">
              <Icon name="MessageSquareText" className="size-5 text-muted" />
              <p className="text-[13px] text-muted">
                Attach files below, then tell me what to do with them.
              </p>
              <p className="text-[12px] text-muted/80">
                Try: convert this to PDF · merge these · split every page
              </p>
            </div>
          ) : null}
          {messages.map((message) =>
            message.role === "user" ? (
              <div key={message.id} className="flex justify-end">
                <div className="max-w-[85%] rounded-[10px] rounded-br-[3px] bg-accent px-3 py-2 text-[13px] leading-relaxed text-white">
                  <p className="whitespace-pre-wrap">{message.text}</p>
                  {message.files?.length ? (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {message.files.map((file) => (
                        <span
                          key={file.name}
                          className="rounded-full bg-white/15 px-2 py-0.5 text-[11.5px]"
                        >
                          {file.name} · {formatBytes(file.size)}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
            ) : (
              <div key={message.id} className="flex justify-start">
                <div className="max-w-[90%] rounded-[10px] rounded-bl-[3px] border border-border bg-surface px-3 py-2 text-[13px] leading-relaxed text-text">
                  {message.running ? (
                    <p className="flex items-center gap-2 text-muted">
                      <Icon name="LoaderCircle" className="size-3.5 animate-spin" />
                      Working on it: {message.operation}…
                    </p>
                  ) : (
                    <>
                      <p className="whitespace-pre-wrap">{message.text}</p>
                      {message.outputs?.length ? (
                        <div className="mt-2 space-y-1.5">
                          {message.outputs.map((output) => (
                            <a
                              key={output.objectUrl}
                              href={output.objectUrl}
                              download={output.name}
                              className="flex items-center justify-between gap-2 rounded-[7px] border border-border bg-surface-2 px-2.5 py-1.5 text-[12.5px] transition-colors hover:border-accent"
                            >
                              <span className="flex min-w-0 items-center gap-2">
                                <Icon name="Download" className="size-3.5 shrink-0 text-accent" />
                                <span className="truncate font-medium">{output.name}</span>
                              </span>
                              <span className="shrink-0 text-muted">{formatBytes(output.size)}</span>
                            </a>
                          ))}
                        </div>
                      ) : null}
                      {message.summary ? (
                        <p className="mt-1.5 text-[12px] text-muted">{message.summary}</p>
                      ) : null}
                      {message.warnings?.length ? (
                        <div className="mt-1.5 space-y-1">
                          {message.warnings.slice(0, 6).map((warningMessage, index) => (
                            <p
                              key={index}
                              className="rounded-[6px] bg-warning-soft/60 px-2 py-1 text-[11.5px] leading-relaxed text-text"
                            >
                              ⚠ {warningMessage}
                            </p>
                          ))}
                        </div>
                      ) : null}
                      {message.serviceUsed ? (
                        <p className="mt-1.5 flex items-center gap-1 text-[11.5px] text-muted">
                          <Icon name="ShieldCheck" className="size-3" />
                          Processed by the APOS online conversion service (uploaded, disclosed per run).
                        </p>
                      ) : null}
                    </>
                  )}
                </div>
              </div>
            ),
          )}
          <div ref={listEndRef} />
        </div>

        {attachments.length > 0 ? (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {Object.entries(
              attachments.reduce<Record<string, number>>((counts, file) => {
                const kind = chatFileKind(file.name, file.type);
                counts[kind] = (counts[kind] ?? 0) + 1;
                return counts;
              }, {}),
            ).map(([kind, count]) => (
              <Badge key={kind} tone={kind === "unknown" ? "warning" : "neutral"}>
                {attachmentSummary(kind as ChatFileKind, count, count === 1)}
              </Badge>
            ))}
            <button
              type="button"
              onClick={clearAttachments}
              className={buttonClasses("secondary", "sm")}
            >
              <Icon name="X" className="size-3.5" />
              Remove all
            </button>
          </div>
        ) : null}

        <form
          className="mt-3 flex items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            send(draft);
          }}
        >
          <input
            ref={attachInputRef}
            type="file"
            multiple
            onChange={(event) => {
              addFiles(Array.from(event.target.files ?? []));
              event.target.value = "";
            }}
            className="hidden"
            aria-label="Attach files to the chat"
          />
          <button
            type="button"
            onClick={() => attachInputRef.current?.click()}
            disabled={running}
            title="Attach files"
            aria-label="Attach files"
            className={buttonClasses("secondary", "sm")}
          >
            <Icon name="Paperclip" className="size-3.5" />
          </button>
          <input
            type="text"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder='e.g. "convert this to PDF" or "merge these"'
            disabled={running}
            aria-label="Conversion command"
            className="h-9 min-w-0 flex-1 rounded-[7px] border border-border bg-surface px-3 text-[13.5px] text-text outline-none placeholder:text-muted focus:border-accent disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={running || (!draft.trim() && attachments.length === 0)}
            className={buttonClasses("primary", "sm")}
          >
            <Icon name="Send" className="size-3.5" />
            Send
          </button>
        </form>

        <div className="mt-2 flex flex-wrap gap-1.5">
          {SUGGESTIONS.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              disabled={running}
              onClick={() => {
                setDraft(suggestion);
                send(suggestion);
              }}
              className="rounded-full border border-border px-2.5 py-1 text-[12px] text-muted transition-colors hover:border-accent hover:text-text disabled:opacity-50"
            >
              {suggestion}
            </button>
          ))}
        </div>
      </Card>

      {attachments.length === 0 ? (
        <ConversionDropzone
          onFiles={addFiles}
          accept=".pdf,.doc,.docx,.rtf,.odt,.xls,.xlsx,.ods,.csv,.ppt,.pptx,.odp,.png,.jpg,.jpeg,.webp,.gif,.bmp,.txt,.md,.html,.htm"
          multiple
          disabled={running}
          title="Drop files for the chat"
          hint="PDF, Word, Excel, PowerPoint, images, TXT, Markdown, HTML"
          note="Files stay in this browser tab unless a command explicitly uses the APOS online conversion service."
          icon="Upload"
          inputLabel="Choose files for the chat"
        />
      ) : null}
    </ToolShell>
  );
}
