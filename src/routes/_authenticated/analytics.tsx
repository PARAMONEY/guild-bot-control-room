import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { MessageSquare, TerminalSquare, UserMinus, UserPlus } from "lucide-react";
import type { ReactNode } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";

import { ConnectPrompt, PageHeader, Panel, StatCard, formatNumber } from "@/components/dashboard/ui";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { dailySeries, retentionRate, tally, type DayPoint } from "@/lib/analytics-model";
import { analyticsQuery, useDashboard } from "@/lib/dashboard-queries";

const PERIODS = [7, 30, 90] as const;
const DEFAULT_PERIOD = 30;

export const Route = createFileRoute("/_authenticated/analytics")({
  validateSearch: (search: Record<string, unknown>): { days?: number } => {
    const days = Number(search["days"]);
    return Number.isInteger(days) && days > 0 && days !== DEFAULT_PERIOD ? { days } : {};
  },
  head: () => ({
    meta: [
      { title: "Analytics · Bot Dashboard" },
      { name: "description", content: "Messages, members, command use and member retention over time." },
      { property: "og:title", content: "Analytics · Bot Dashboard" },
      { property: "og:description", content: "Messages, members, command use and member retention over time." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AnalyticsPage,
});

const shortDay = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });

function ChartCard({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <Panel className="min-w-0 p-4 md:p-5">
      <h2 className="font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{hint}</p>
      <div className="mt-4">{children}</div>
    </Panel>
  );
}

// An array, not a fragment: the chart library only recognises its parts as direct children.
const axes = [
  <CartesianGrid key="grid" vertical={false} />,
  <XAxis key="x" dataKey="day" tickFormatter={shortDay} tickLine={false} axisLine={false} minTickGap={28} />,
  <YAxis key="y" allowDecimals={false} tickLine={false} axisLine={false} width={36} />,
  <ChartTooltip key="tip" content={<ChartTooltipContent labelFormatter={(value) => shortDay(String(value))} />} />,
];
const CHART_CLASS = "aspect-auto h-56 w-full";

const messagesConfig = { messages: { label: "Messages", color: "var(--info)" } } satisfies ChartConfig;
const membersConfig = { members: { label: "Members", color: "var(--success)" } } satisfies ChartConfig;
const flowConfig = {
  joins: { label: "Joined", color: "var(--success)" },
  leaves: { label: "Left", color: "var(--destructive)" },
} satisfies ChartConfig;
const commandsConfig = { commands: { label: "Commands", color: "var(--violet)" } } satisfies ChartConfig;

function BarList({ rows, empty, capitalize }: { rows: { name: string; count: number }[]; empty: string; capitalize?: boolean }) {
  const max = Math.max(1, ...rows.map((row) => row.count));
  if (rows.length === 0) return <p className="py-6 text-center text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="space-y-2.5">
      {rows.map((row) => (
        <li key={row.name}>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 text-sm">
            <span className={capitalize ? "truncate capitalize" : "truncate"}>{row.name}</span>
            <span className="tabular-nums text-muted-foreground">{formatNumber(row.count)}</span>
          </div>
          <div className="mt-1 h-1.5 rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary" style={{ width: `${(row.count / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function Retention({ label, outcome }: { label: string; outcome: { retained: number; left: number; unknown: number } }) {
  const rate = retentionRate(outcome);
  return (
    <div className="rounded-lg border border-border bg-background/40 p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1.5 text-2xl font-semibold tabular-nums">{rate === null ? "—" : `${rate}%`}</p>
      <p className="mt-1 text-xs text-muted-foreground">
        {rate === null
          ? "Not enough confirmed joins yet"
          : `${formatNumber(outcome.retained)} stayed · ${formatNumber(outcome.left)} left`}
      </p>
    </div>
  );
}

function AnalyticsPage() {
  const { snapshot } = useDashboard();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const days = PERIODS.find((period) => period === search.days) ?? DEFAULT_PERIOD;
  const report = useQuery(analyticsQuery(snapshot?.guildId ?? null, days)).data;

  const analytics = report?.analytics ?? null;
  const series: DayPoint[] = dailySeries(analytics, report?.usage.daily ?? [], days, new Date());
  const sum = (key: "messages" | "joins" | "leaves") => series.reduce((total, point) => total + point[key], 0);
  const hasDaily = (analytics?.daily.length ?? 0) > 0;
  const retention = analytics?.retention ?? null;

  return (
    <>
      <PageHeader
        title="Analytics"
        description="Messages, members and command use over time."
        action={
          <Select
            value={String(days)}
            onValueChange={(value) =>
              void navigate({
                to: ".",
                search: (prev) => {
                  const { days: _old, ...rest } = prev;
                  return Number(value) === DEFAULT_PERIOD ? rest : { ...rest, days: Number(value) };
                },
              })
            }
          >
            <SelectTrigger aria-label="Period" className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PERIODS.map((period) => (
                <SelectItem key={period} value={String(period)}>
                  Last {period} days
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />
      {!snapshot ? (
        <ConnectPrompt />
      ) : report && !hasDaily ? (
        <p className="mb-6 rounded-xl border border-border bg-card p-3 pl-4 text-sm text-muted-foreground">
          Daily numbers appear once your bot runs the newest add-on file and has recorded some activity.
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon={MessageSquare} label="Messages" value={formatNumber(sum("messages"))} tone="info" />
        <StatCard icon={UserPlus} label="Joined" value={formatNumber(sum("joins"))} tone="success" />
        <StatCard icon={UserMinus} label="Left" value={formatNumber(sum("leaves"))} tone="danger" />
        <StatCard icon={TerminalSquare} label="Commands" value={formatNumber(report?.usage.total ?? 0)} tone="violet" />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <ChartCard title="Messages" hint="Messages sent in the server each day.">
          <ChartContainer config={messagesConfig} className={CHART_CLASS}>
            <BarChart data={series}>
              {axes}
              <Bar dataKey="messages" fill="var(--color-messages)" radius={[3, 3, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ChartContainer>
        </ChartCard>

        <ChartCard title="Members" hint="How many members the server had at the end of each day.">
          <ChartContainer config={membersConfig} className={CHART_CLASS}>
            <LineChart data={series}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="day" tickFormatter={shortDay} tickLine={false} axisLine={false} minTickGap={28} />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={44} domain={["auto", "auto"]} />
              <ChartTooltip content={<ChartTooltipContent labelFormatter={(value) => shortDay(String(value))} />} />
              <Line dataKey="members" stroke="var(--color-members)" strokeWidth={2} dot={false} connectNulls isAnimationActive={false} />
            </LineChart>
          </ChartContainer>
        </ChartCard>

        <ChartCard title="Joins and leaves" hint="New members and departures the bot saw each day.">
          <ChartContainer config={flowConfig} className={CHART_CLASS}>
            <BarChart data={series}>
              {axes}
              <Bar dataKey="joins" fill="var(--color-joins)" radius={[3, 3, 0, 0]} isAnimationActive={false} />
              <Bar dataKey="leaves" fill="var(--color-leaves)" radius={[3, 3, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ChartContainer>
        </ChartCard>

        <ChartCard
          title="Command use"
          hint={`${formatNumber(report?.usage.users ?? 0)} ${report?.usage.users === 1 ? "person" : "people"} used a command in this period.`}
        >
          <ChartContainer config={commandsConfig} className={CHART_CLASS}>
            <AreaChart data={series}>
              {axes}
              <Area dataKey="commands" stroke="var(--color-commands)" fill="var(--color-commands)" fillOpacity={0.2} strokeWidth={2} isAnimationActive={false} />
            </AreaChart>
          </ChartContainer>
        </ChartCard>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <ChartCard title="Top commands" hint="The commands used most in this period.">
          <BarList
            rows={(report?.usage.top ?? []).map((row) => ({ name: `/${row.command}`, count: row.uses }))}
            empty="No commands were used in this period."
          />
        </ChartCard>

        <ChartCard
          title="Member retention"
          hint="Of the members who joined in the last 120 days, how many were still here later. Only confirmed outcomes count."
        >
          <div className="grid grid-cols-2 gap-3">
            <Retention label="Still here after 7 days" outcome={retention?.day7 ?? { retained: 0, left: 0, unknown: 0 }} />
            <Retention label="Still here after 30 days" outcome={retention?.day30 ?? { retained: 0, left: 0, unknown: 0 }} />
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            {formatNumber(retention?.joins ?? 0)} tracked joins. Members who were already in the server before the bot started tracking are not included.
          </p>
        </ChartCard>

        <ChartCard title="Moderation actions" hint="The most recent 100 cases, by kind.">
          <BarList rows={tally((snapshot?.cases ?? []).map((item) => item.action))} empty="No moderation cases yet." capitalize />
        </ChartCard>

        <ChartCard title="Tickets" hint="The most recent 100 tickets, by status.">
          <BarList rows={tally((snapshot?.tickets ?? []).map((item) => item.status))} empty="No tickets yet." capitalize />
        </ChartCard>
      </div>
    </>
  );
}
