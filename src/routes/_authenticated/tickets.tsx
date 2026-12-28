import { createFileRoute } from "@tanstack/react-router";
import { Ticket as TicketIcon } from "lucide-react";

import {
  ConnectPrompt,
  DataTable,
  EmptyState,
  PageHeader,
  Panel,
  Pill,
  UserCell,
  formatDate,
  type Column,
  type Tone,
} from "@/components/dashboard/ui";
import { useDashboard } from "@/lib/dashboard-queries";
import type { Ticket } from "@/lib/sync-schema";

export const Route = createFileRoute("/_authenticated/tickets")({
  head: () => ({
    meta: [
      { title: "Tickets · Bot Dashboard" },
      { name: "description", content: "Support tickets opened in your server and who is handling them." },
      { property: "og:title", content: "Tickets · Bot Dashboard" },
      { property: "og:description", content: "Support tickets opened in your server and who is handling them." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TicketsPage,
});

const statusTones: Record<string, Tone> = { open: "success", closed: "muted", failed: "danger", creating: "info" };

const columns: Column<Ticket>[] = [
  { header: "Ticket", cell: (t) => <span className="font-mono text-sm">#{t.ticketNumber}</span>, className: "w-16" },
  { header: "Opened by", cell: (t) => <UserCell name={t.username} id={t.userId} /> },
  { header: "Status", cell: (t) => <Pill tone={statusTones[t.status] ?? "muted"}>{t.status}</Pill> },
  { header: "Type", cell: (t) => <span className="text-sm">{t.type}</span>, wideOnly: true },
  { header: "Priority", cell: (t) => <span className="text-sm capitalize">{t.priority}</span>, wideOnly: true },
  {
    header: "Claimed by",
    cell: (t) => <span className="text-sm text-muted-foreground">{t.claimedBy ?? "—"}</span>,
    wideOnly: true,
  },
  {
    header: "Opened",
    cell: (t) => <span className="whitespace-nowrap text-sm text-muted-foreground">{formatDate(t.createdAt)}</span>,
    wideOnly: true,
  },
];

function TicketsPage() {
  const { snapshot } = useDashboard();
  return (
    <>
      <PageHeader title="Tickets" description="The 100 most recent support tickets." />
      {!snapshot ? (
        <ConnectPrompt />
      ) : (
        <Panel className="overflow-hidden">
          {snapshot.tickets.length === 0 ? (
            <EmptyState icon={TicketIcon} title="No tickets yet" hint="Tickets members open will be listed here." />
          ) : (
            <DataTable columns={columns} rows={snapshot.tickets} rowKey={(t) => String(t.ticketNumber)} />
          )}
        </Panel>
      )}
    </>
  );
}
