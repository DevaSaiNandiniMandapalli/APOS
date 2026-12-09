import { useState } from "react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Icon } from "@/components/ui/Icon";
import { buttonClasses } from "@/components/ui/Button";
import { ToolShell, ToolStep } from "@/components/processing/ToolShell";
import { ConversionErrorPanel } from "@/components/conversion/ConversionError";
import { ConversionNote } from "@/components/conversion/ConversionOptions";
import {
  ConversionError,
  toConversionError,
} from "@/core/conversion/conversion-errors";
import {
  API_ENDPOINTS,
  sendPlaygroundRequest,
  type ApiPlaygroundResult,
} from "@/core/developer/api-playground";

export function ApiPlaygroundTool() {
  const [endpointIndex, setEndpointIndex] = useState(0);
  const [body, setBody] = useState('{\n  "message": "hello APOS",\n  "count": 2\n}');
  const [result, setResult] = useState<ApiPlaygroundResult | null>(null);
  const [error, setError] = useState<ConversionError | null>(null);
  const [running, setRunning] = useState(false);
  const [copied, setCopied] = useState(false);
  const endpoint = API_ENDPOINTS[endpointIndex];

  const send = async () => {
    setError(null);
    setResult(null);
    setRunning(true);
    const controller = new AbortController();
    try {
      const next = await sendPlaygroundRequest(endpoint, body, controller.signal);
      setResult(next);
    } catch (cause) {
      setError(toConversionError(cause));
    } finally {
      setRunning(false);
    }
  };

  const copy = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.body);
      setCopied(true);
      globalThis.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <ToolShell
      title="API Playground"
      description="Exercise a fixed allowlist of local APOS API reads and a bounded JSON echo. This is a development surface, not an arbitrary HTTP proxy."
      icon="Terminal"
      mode="local-service"
      limits={
        <>
          Same-origin allowlisted endpoints only. JSON echo bodies are limited
          to 64 KB. No arbitrary URL, headers, credentials or file upload.
        </>
      }
      aside={
        <>
          <Card>
            <h2 className="text-[13px] font-semibold text-text">Allowed endpoints</h2>
            <ul className="mt-1.5 space-y-1 text-[11px] leading-relaxed text-muted">
              {API_ENDPOINTS.map((item) => (
                <li key={`${item.method}-${item.path}`} className="font-mono text-[10.5px]">
                  {item.method} {item.path}
                </li>
              ))}
            </ul>
          </Card>
          <Card className="border-warning/30 bg-warning-soft/40">
            <h2 className="text-[13px] font-semibold text-text">Controlled local API</h2>
            <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
              This tool cannot send requests to external hosts, attach files,
              set arbitrary headers or execute code. It is an API explorer, not
              a proxy. Development-only endpoints are hidden in production
              builds and return 404 on a production API.
            </p>
          </Card>
        </>
      }
    >
      <ToolStep
        step={1}
        title="Choose an allowlisted request"
        description="Only APOS-owned local endpoints are available. The URL is never user-supplied."
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
          <label className="text-[11.5px] font-medium text-text">
            Endpoint
            <select
              value={endpointIndex}
              onChange={(event) => {
                setEndpointIndex(Number(event.target.value));
                setResult(null);
                setError(null);
              }}
              disabled={running}
              className="mt-1 h-9 w-full rounded-[7px] border border-border bg-surface px-2 text-[12.5px] text-text outline-none focus:border-accent/60"
            >
              {API_ENDPOINTS.map((item, index) => (
                <option key={`${item.method}-${item.path}`} value={index}>
                  {item.method} {item.path} — {item.label}
                </option>
              ))}
            </select>
          </label>
          <div className="flex items-end">
            <button
              type="button"
              onClick={() => void send()}
              disabled={running}
              className={buttonClasses("primary", "md")}
            >
              <Icon name="Terminal" className="size-4" />
              {running ? "Sending…" : "Send request"}
            </button>
          </div>
        </div>
        <p className="mt-2 text-[11px] text-muted">{endpoint.description}</p>
        {endpoint.method === "POST" ? (
          <label className="mt-3 block text-[11.5px] font-medium text-text">
            JSON body
            <textarea
              value={body}
              onChange={(event) => setBody(event.target.value)}
              rows={8}
              spellCheck={false}
              disabled={running}
              className="mt-1 w-full rounded-[7px] border border-border bg-surface-2 p-2.5 font-mono text-[11px] leading-relaxed text-text outline-none focus:border-accent/60"
            />
          </label>
        ) : (
          <ConversionNote>
            GET requests do not send a body. Responses are displayed below.
          </ConversionNote>
        )}
      </ToolStep>

      {error ? <ConversionErrorPanel error={error} /> : null}
      {result ? (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[13px] font-semibold text-text">Response</h2>
              <Badge tone={result.status >= 200 && result.status < 300 ? "success" : "danger"}>
                HTTP {result.status} {result.statusText}
              </Badge>
              <Badge tone="neutral">{result.durationMs} ms</Badge>
              {result.truncated ? <Badge tone="warning">truncated</Badge> : null}
            </div>
            <button
              type="button"
              onClick={() => void copy()}
              className={buttonClasses("secondary", "sm")}
            >
              <Icon name="Copy" className="size-3.5" />
              {copied ? "Copied" : "Copy body"}
            </button>
          </div>
          <p className="mt-1 text-[10.5px] text-faint">
            Content-Type: {result.contentType ?? "unknown"}
          </p>
          <pre className="mt-2 max-h-96 overflow-auto rounded-[7px] bg-surface-2 p-3 text-[10.5px] leading-relaxed text-text">
            {result.body}
          </pre>
        </Card>
      ) : null}
    </ToolShell>
  );
}
