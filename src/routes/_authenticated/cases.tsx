import { createFileRoute } from "@tanstack/react-router";
import { Gavel } from "lucide-react";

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
import type { ModerationCase } from "@/lib/sync-schema";

export const Route = createFileRoute("/_authenticated/cases")({
  head: () => ({
    meta: [
      { title: "Moderation Cases · Bot Dashboard" },
      { name: "description", content: "Warnings, timeouts, kicks and bans handed out in your server." },
      { property: "og:title", content: "Moderation Cases · Bot Dashboard" },
      { property: "og:description", content: "Warnings, timeouts, kicks and bans handed out in your server." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CasesPage,
});

const actionTones: Record<string, Tone> = {
  warn: "warning",
  timeout: "info",
  kick: "violet",
  ban: "danger",
  unwarn: "success",
  unban: "success",
  timeout_clear: "success",
};

const person = (tag: string, id: string) => (
  <div className="min-w-0">
    <p className="truncate text-sm font-medium">{tag || "Unknown"}</p>
    <p className="truncate font-mono text-xs text-muted-foreground">{id}</p>
  </div>
);

const columns: Column<ModerationCase>[] = [
  { header: "Case", cell: (c) => <span className="font-mono text-sm">#{c.caseNumber}</span>, className: "w-16" },
  {
    header: "Action",
    cell: (c) => <Pill tone={actionTones[c.action] ?? "muted"}>{c.action.replace(/_/g, " ")}</Pill>,
  },
  { header: "Member", cell: (c) => person(c.targetTag, c.targetId) },
  { header: "Moderator", cell: (c) => person(c.actorTag, c.actorId), wideOnly: true },
  {
    header: "Reason",
    cell: (c) => <p className="max-w-xs truncate text-sm text-muted-foreground" title={c.reason}>{c.reason}</p>,
    wideOnly: true,
  },
  {
    header: "When",
    cell: (c) => <span className="whitespace-nowrap text-sm text-muted-foreground">{formatDate(c.createdAt)}</span>,
    wideOnly: true,
  },
];

function CasesPage() {
  const { snapshot } = useDashboard();
  return (
    <>
      <PageHeader title="Moderation Cases" description="The 100 most recent moderation actions." />
      {!snapshot ? (
        <ConnectPrompt />
      ) : (
        <Panel className="overflow-hidden">
          {snapshot.cases.length === 0 ? (
            <EmptyState icon={Gavel} title="No moderation cases" hint="Warnings, timeouts, kicks and bans will be listed here." />
          ) : (
            <DataTable columns={columns} rows={snapshot.cases} rowKey={(c) => String(c.caseNumber)} />
          )}
        </Panel>
      )}
    </>
  );
}
