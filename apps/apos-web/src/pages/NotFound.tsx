import { Link } from "react-router-dom";
import { buttonClasses } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";

export function NotFoundPage() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-16 text-center">
      <span className="flex size-12 items-center justify-center rounded-full border border-border bg-surface-2 text-muted">
        <Icon name="FileSearch" className="size-6" />
      </span>
      <h1 className="mt-4 text-[22px] font-semibold text-text">
        This page does not exist
      </h1>
      <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
        The route may have moved, or the tool or studio identifier is not part
        of the APOS directory.
      </p>
      <Link to="/" className={buttonClasses("primary", "md", "mt-5")}>
        Back to overview
      </Link>
    </div>
  );
}
