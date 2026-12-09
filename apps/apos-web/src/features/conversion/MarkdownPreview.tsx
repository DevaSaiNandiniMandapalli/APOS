import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

/**
 * Live Markdown preview. Raw HTML is skipped, and images are rendered as text
 * placeholders so the preview never fetches an external resource.
 */
export function MarkdownPreview({ markdown }: { markdown: string }) {
  return (
    <div className="apos-markdown text-[13px] leading-relaxed text-text">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        skipHtml
        urlTransform={(url) =>
          /^(https?:|mailto:|#)/i.test(url.trim()) ? url : ""
        }
        components={{
          h1: ({ children }) => (
            <h1 className="mb-3 mt-5 border-b border-border pb-1.5 text-[22px] font-semibold leading-tight text-accent first:mt-0">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="mb-2 mt-5 text-[18px] font-semibold leading-tight text-text">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="mb-1.5 mt-4 text-[15px] font-semibold text-text">
              {children}
            </h3>
          ),
          p: ({ children }) => <p className="my-2">{children}</p>,
          ul: ({ children }) => (
            <ul className="my-2 list-disc space-y-1 pl-5">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="my-2 list-decimal space-y-1 pl-5">{children}</ol>
          ),
          li: ({ children }) => <li className="pl-0.5">{children}</li>,
          blockquote: ({ children }) => (
            <blockquote className="my-3 border-l-[3px] border-accent bg-surface-2 px-3 py-1.5 text-muted">
              {children}
            </blockquote>
          ),
          code: ({ className, children }) => {
            const block = Boolean(className);
            return block ? (
              <code className="block overflow-x-auto whitespace-pre rounded-[6px] bg-surface-3 p-3 font-mono text-[11.5px] leading-relaxed text-text">
                {children}
              </code>
            ) : (
              <code className="rounded-[3px] bg-surface-3 px-1 py-0.5 font-mono text-[11.5px] text-text">
                {children}
              </code>
            );
          },
          pre: ({ children }) => <pre className="my-3">{children}</pre>,
          table: ({ children }) => (
            <div className="my-3 overflow-x-auto rounded-[7px] border border-border">
              <table className="w-full border-collapse text-[11.5px]">
                {children}
              </table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="bg-surface-2 text-left">{children}</thead>
          ),
          th: ({ children }) => (
            <th className="border border-border px-2 py-1.5 font-semibold">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="border border-border px-2 py-1.5 align-top">
              {children}
            </td>
          ),
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noreferrer noopener"
              className="font-medium text-accent underline decoration-accent/40 underline-offset-2"
            >
              {children}
            </a>
          ),
          img: ({ alt }) => (
            <span className="my-1 inline-block rounded-[5px] border border-dashed border-border-strong bg-surface-2 px-2 py-1 text-[11px] text-faint">
              [Image not loaded: {alt || "no alt text"}]
            </span>
          ),
          hr: () => <hr className="my-4 border-border" />,
          input: (props) => (
            <input
              {...props}
              disabled
              className="mr-1 align-middle accent-[var(--color-accent)]"
            />
          ),
        }}
      >
        {markdown}
      </ReactMarkdown>
    </div>
  );
}
