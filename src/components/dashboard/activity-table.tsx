import { Activity } from "lucide-react";

import type { CommandEvent } from "@/lib/dashboard.functions";

import { DataTable, EmptyState, Pill, UserCell, formatDate, type Column } from "./ui";

const columns: Column<CommandEvent>[] = [
  { header: "Type", cell: () => <Pill tone="primary">Command</Pill>, wideOnly: true },
  {
    header: "Who",
    cell: (e) => <UserCell name={e.username} id={e.userId} avatarUrl={e.avatarUrl} />,
  },
  { header: "What", cell: (e) => <span className="font-mono text-sm">/{e.command}</span> },
  {
    header: "When",
    cell: (e) => <span className="text-sm text-muted-foreground">{formatDate(e.occurredAt)}</span>,
    wideOnly: true,
  },
];

export function ActivityTable({ events }: { events: CommandEvent[] }) {
  if (events.length === 0) {
    return (
      <EmptyState
        icon={Activity}
        title="No commands used yet"
        hint="Commands people run in this server show up here from the moment the bot is connected."
      />
    );
  }
  return <DataTable columns={columns} rows={events} rowKey={(e) => e.id} />;
}
