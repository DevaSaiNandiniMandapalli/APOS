import { useMemo } from "react";
import { createHtmlBuildContext, sanitizeHtml } from "@/core/conversion/html-document";
import { CONVERSION_LIMITS } from "@/core/conversion/conversion-limits";

/**
 * Live preview of the sanitized HTML. The preview uses exactly the same
 * sanitizer as the PDF builder, so it can never render script, styles,
 * event handlers or external resources.
 */
export function HtmlPreview({ html }: { html: string }) {
  const { sanitized, error } = useMemo(() => {
    if (!html.trim()) return { sanitized: "", error: null as string | null };
    const context = createHtmlBuildContext(595.28 - 36 * 2);
    context.elementBudget = 5_000;
    try {
      const document_ = sanitizeHtml(html.slice(0, CONVERSION_LIMITS.htmlPreviewCharacters), context);
      return { sanitized: document_.body.innerHTML, error: null };
    } catch {
      return {
        sanitized: "",
        error: "Preview is capped at 5,000 elements. The PDF uses the full document.",
      };
    }
  }, [html]);

  if (error) {
    return (
      <p className="rounded-[6px] border border-warning/30 bg-warning-soft px-2.5 py-2 text-[11px] text-muted">
        {error}
      </p>
    );
  }
  if (!sanitized) {
    return <p className="text-[11px] text-muted">Nothing to preview yet.</p>;
  }
  return (
    <div
      className="apos-html-preview"
      // The string is produced by the APOS HTML sanitizer: scripts, styles,
      // event-handler attributes and unsafe hrefs never survive it.
      dangerouslySetInnerHTML={{ __html: sanitized }}
    />
  );
}
