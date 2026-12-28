import { createFileRoute } from "@tanstack/react-router";
import { Trophy } from "lucide-react";

import {
  ConnectPrompt,
  DataTable,
  EmptyState,
  PageHeader,
  Panel,
  Pill,
  UserCell,
  formatDuration,
  formatNumber,
  type Column,
} from "@/components/dashboard/ui";
import { useDashboard } from "@/lib/dashboard-queries";
import type { LeaderboardEntry } from "@/lib/sync-schema";

export const Route = createFileRoute("/_authenticated/leaderboard")({
  head: () => ({
    meta: [
      { title: "Leaderboard · Bot Dashboard" },
      { name: "description", content: "The most active members of your server by level and XP." },
      { property: "og:title", content: "Leaderboard · Bot Dashboard" },
      { property: "og:description", content: "The most active members of your server by level and XP." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LeaderboardPage,
});

const columns: Column<LeaderboardEntry>[] = [
  {
    header: "#",
    cell: (_row, i) => <span className="font-semibold tabular-nums text-muted-foreground">{i + 1}</span>,
    className: "w-12",
  },
  { header: "Member", cell: (r) => <UserCell name={r.username} id={r.userId} avatarUrl={r.avatarUrl} /> },
  { header: "Level", cell: (r) => <Pill tone="primary">Lvl {r.level}</Pill> },
  { header: "XP", cell: (r) => <span className="tabular-nums">{formatNumber(r.totalXp)}</span>, wideOnly: true },
  { header: "Messages", cell: (r) => <span className="tabular-nums">{formatNumber(r.messages)}</span>, wideOnly: true },
  { header: "Voice", cell: (r) => <span className="tabular-nums">{formatDuration(r.voiceSeconds)}</span>, wideOnly: true },
];

function LeaderboardPage() {
  const { snapshot } = useDashboard();
  return (
    <>
      <PageHeader title="Leaderboard" description="Your top 100 members by total XP." />
      {!snapshot ? (
        <ConnectPrompt />
      ) : (
        <Panel className="overflow-hidden">
          {snapshot.leaderboard.length === 0 ? (
            <EmptyState icon={Trophy} title="Nobody has earned XP yet" hint="Members appear here once they start chatting." />
          ) : (
            <DataTable columns={columns} rows={snapshot.leaderboard} rowKey={(r) => r.userId} />
          )}
        </Panel>
      )}
    </>
  );
}
