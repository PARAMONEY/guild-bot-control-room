import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import {
  Hash,
  MessageSquare,
  Rocket,
  Server,
  Shield,
  Smile,
  TerminalSquare,
  Users,
  type LucideIcon,
} from "lucide-react";

import { ActivityTable } from "@/components/dashboard/activity-table";
import {
  ConnectPrompt,
  PageHeader,
  Panel,
  Pill,
  StatCard,
  formatAgo,
  formatNumber,
} from "@/components/dashboard/ui";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { customizationQuery, useDashboard } from "@/lib/dashboard-queries";

export const Route = createFileRoute("/_authenticated/overview")({
  head: () => ({
    meta: [
      { title: "Overview · Bot Dashboard" },
      { name: "description", content: "Health and live numbers for your Discord bot and server." },
      { property: "og:title", content: "Overview · Bot Dashboard" },
      { property: "og:description", content: "Health and live numbers for your Discord bot and server." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: OverviewPage,
});

function MiniStat({ icon: Icon, label, value, color }: { icon: LucideIcon; label: string; value: number | undefined; color: string }) {
  return (
    <div className="rounded-lg border border-border bg-background/40 p-3">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Icon className={`size-4 ${color}`} />
        {label}
      </div>
      <p className="mt-1.5 text-lg font-semibold tabular-nums">{value === undefined ? "—" : formatNumber(value)}</p>
    </div>
  );
}

function OverviewPage() {
  const { snapshot, servers, events } = useDashboard();
  const { server } = Route.useSearch();
  const { commands: catalog } = useSuspenseQuery(customizationQuery).data;
  // Before the bot connects the page shows its full layout with empty numbers.
  const guild = snapshot?.guild ?? null;
  const commandCount = snapshot ? snapshot.commands.length : catalog.length;
  const figure = (value: number | undefined) => (value === undefined ? "—" : formatNumber(value));

  return (
    <>
      <PageHeader title="Overview" description="Health and live numbers for your bot." />
      {!snapshot ? <ConnectPrompt /> : null}
      <div className="space-y-8">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard icon={Server} label="Servers" value={snapshot ? formatNumber(servers.length) : "—"} />
            <StatCard icon={TerminalSquare} label="Commands" value={formatNumber(commandCount)} tone="violet" />
            <StatCard icon={Users} label="Members" value={figure(guild?.memberCount)} tone="success" />
            <StatCard icon={MessageSquare} label="Messages" value={figure(guild?.totalMessages)} tone="info" />
          </div>

          <section>
            <h2 className="text-lg font-semibold">Server Overview</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Live numbers for your Discord server{snapshot ? ` · updated ${formatAgo(snapshot.syncedAt)}` : ""}
            </p>
            <Panel className="mt-4 p-4 md:p-5">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
                <div className="flex min-w-0 items-center gap-4">
                  <Avatar className="size-14 shrink-0 rounded-xl">
                    {guild?.iconUrl ? <AvatarImage src={guild.iconUrl} alt="" /> : null}
                    <AvatarFallback className="rounded-xl bg-muted text-lg">
                      {(guild?.name ?? "?").slice(0, 1).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <p className="truncate text-lg font-semibold">{guild?.name ?? "Your server"}</p>
                    <p className="truncate font-mono text-xs text-muted-foreground">{guild?.id ?? "Shown once your bot is online"}</p>
                  </div>
                </div>
                <Pill tone="primary">
                  <Rocket className="size-3.5" />
                  Level {guild?.boostTier ?? 0}
                </Pill>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                <MiniStat icon={Rocket} label="Boosts" value={guild?.boostCount} color="text-violet" />
                <MiniStat icon={Users} label="Members" value={guild?.memberCount} color="text-info" />
                <MiniStat icon={Hash} label="Channels" value={guild?.channelCount} color="text-success" />
                <MiniStat icon={Shield} label="Roles" value={guild?.roleCount} color="text-warning" />
                <MiniStat icon={Smile} label="Emojis" value={guild?.emojiCount} color="text-destructive" />
              </div>
            </Panel>
          </section>

          <section>
            <div className="flex items-end justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-lg font-semibold">Recent Activity</h2>
                <p className="mt-1 text-sm text-muted-foreground">The latest commands people used.</p>
              </div>
              <Link
                to="/activity"
                search={server ? { server } : {}}
                className="shrink-0 text-sm font-medium text-primary-glow hover:underline"
              >
                View all
              </Link>
            </div>
            <Panel className="mt-4 overflow-hidden">
              <ActivityTable events={events.slice(0, 8)} />
            </Panel>
          </section>
      </div>
    </>
  );
}
