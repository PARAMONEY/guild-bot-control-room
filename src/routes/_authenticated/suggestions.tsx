import { createFileRoute } from "@tanstack/react-router";
import { Lightbulb, ThumbsDown, ThumbsUp } from "lucide-react";

import {
  ConnectPrompt,
  DataTable,
  EmptyState,
  PageHeader,
  Panel,
  Pill,
  formatDate,
  type Column,
  type Tone,
} from "@/components/dashboard/ui";
import { useDashboard } from "@/lib/dashboard-queries";
import type { Suggestion } from "@/lib/sync-schema";

export const Route = createFileRoute("/_authenticated/suggestions")({
  head: () => ({
    meta: [
      { title: "Suggestions · Bot Dashboard" },
      { name: "description", content: "Ideas from your members and how the community voted." },
      { property: "og:title", content: "Suggestions · Bot Dashboard" },
      { property: "og:description", content: "Ideas from your members and how the community voted." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SuggestionsPage,
});

const statusTones: Record<string, Tone> = { pending: "warning", in_progress: "info", accepted: "success", denied: "danger" };

const columns: Column<Suggestion>[] = [
  {
    header: "Suggestion",
    cell: (s) => (
      <div className="min-w-0 max-w-md">
        <p className="line-clamp-2 text-sm">{s.text}</p>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">by {s.authorName || "Unknown"}</p>
      </div>
    ),
  },
  { header: "Status", cell: (s) => <Pill tone={statusTones[s.status] ?? "muted"}>{s.status.replace(/_/g, " ")}</Pill> },
  {
    header: "Votes",
    cell: (s) => (
      <span className="flex items-center gap-3 whitespace-nowrap text-sm tabular-nums">
        <span className="flex items-center gap-1 text-success"><ThumbsUp className="size-3.5" />{s.upvotes}</span>
        <span className="flex items-center gap-1 text-destructive"><ThumbsDown className="size-3.5" />{s.downvotes}</span>
      </span>
    ),
    wideOnly: true,
  },
  {
    header: "Posted",
    cell: (s) => <span className="whitespace-nowrap text-sm text-muted-foreground">{formatDate(s.createdAt)}</span>,
    wideOnly: true,
  },
];

function SuggestionsPage() {
  const { snapshot } = useDashboard();
  return (
    <>
      <PageHeader title="Suggestions" description="The 100 most recent suggestions." />
      {!snapshot ? (
        <ConnectPrompt />
      ) : (
        <Panel className="overflow-hidden">
          {snapshot.suggestions.length === 0 ? (
            <EmptyState icon={Lightbulb} title="No suggestions yet" hint="Ideas your members post will be listed here." />
          ) : (
            <DataTable columns={columns} rows={snapshot.suggestions} rowKey={(s, i) => s.id || String(i)} />
          )}
        </Panel>
      )}
    </>
  );
}
