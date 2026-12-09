import { studios } from "@/lib/studios";
import { toolStats } from "@/lib/tools";
import { PageHeader } from "@/components/ui/PageHeader";
import { StudioCard } from "@/components/tools/StudioCard";

export function StudiosPage() {
  return (
    <div>
      <PageHeader
        eyebrow="Product structure"
        title="All studios"
        description={`APOS is organized into ${studios.length} studios and ${toolStats.total} tools. Each studio owns a focused set of document operations.`}
      />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {studios.map((studio) => (
          <StudioCard key={studio.id} studio={studio} />
        ))}
      </div>
    </div>
  );
}
