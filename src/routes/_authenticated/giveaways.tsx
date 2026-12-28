import { createFileRoute } from "@tanstack/react-router";
import { Gift } from "lucide-react";

import {
  ConnectPrompt,
  DataTable,
  EmptyState,
  PageHeader,
  Panel,
  Pill,
  formatDate,
  formatNumber,
  type Column,
  type Tone,
} from "@/components/dashboard/ui";
import { useDashboard } from "@/lib/dashboard-queries";
import type { Giveaway } from "@/lib/sync-schema";

export const Route = createFileRoute("/_authenticated/giveaways")({
  head: () => ({
    meta: [
      { title: "Giveaways · Bot Dashboard" },
      { name: "description", content: "Running and finished giveaways in your server." },
      { property: "og:title", content: "Giveaways · Bot Dashboard" },
      { property: "og:description", content: "Running and finished giveaways in your server." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: GiveawaysPage,
});

const statusTones: Record<string, Tone> = { active: "success", ended: "muted", cancelled: "danger", ending: "warning" };

const columns: Column<Giveaway>[] = [
  { header: "Prize", cell: (g) => <p className="max-w-xs truncate text-sm font-medium">{g.prize}</p> },
  { header: "Status", cell: (g) => <Pill tone={statusTones[g.status] ?? "info"}>{g.status}</Pill> },
  { header: "Entries", cell: (g) => <span className="tabular-nums">{formatNumber(g.entrants)}</span> },
  { header: "Winners", cell: (g) => <span className="tabular-nums">{g.winnerCount}</span>, wideOnly: true },
  {
    header: "Ends",
    cell: (g) => <span className="whitespace-nowrap text-sm text-muted-foreground">{formatDate(g.endsAt)}</span>,
    wideOnly: true,
  },
];

function GiveawaysPage() {
  const { snapshot } = useDashboard();
  return (
    <>
      <PageHeader title="Giveaways" description="The 50 most recent giveaways." />
      {!snapshot ? (
        <ConnectPrompt />
      ) : (
        <Panel className="overflow-hidden">
          {snapshot.giveaways.length === 0 ? (
            <EmptyState icon={Gift} title="No giveaways yet" hint="Giveaways you start in Discord will be listed here." />
          ) : (
            <DataTable columns={columns} rows={snapshot.giveaways} rowKey={(g, i) => g.id || String(i)} />
          )}
        </Panel>
      )}
    </>
  );
}
