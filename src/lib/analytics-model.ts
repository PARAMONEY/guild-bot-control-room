import type { Analytics } from "./sync-schema";

export interface DayPoint {
  day: string;
  messages: number;
  members: number | null;
  joins: number;
  leaves: number;
  commands: number;
}

/** The last `count` calendar days in UTC, oldest first, ending today. */
export function lastDays(count: number, today: Date): string[] {
  const end = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return Array.from({ length: count }, (_, i) => new Date(end - (count - 1 - i) * 86_400_000).toISOString().slice(0, 10));
}

/** One point per day of the period; days the bot recorded nothing count as zero. */
export function dailySeries(
  analytics: Analytics | null,
  commandsByDay: { day: string; uses: number }[],
  days: number,
  today: Date,
): DayPoint[] {
  const recorded = new Map((analytics?.daily ?? []).map((row) => [row.day, row]));
  const commands = new Map(commandsByDay.map((row) => [row.day, row.uses]));
  return lastDays(days, today).map((day) => {
    const row = recorded.get(day);
    return {
      day,
      messages: row?.messages ?? 0,
      members: row?.members ?? null,
      joins: row?.joins ?? 0,
      leaves: row?.leaves ?? 0,
      commands: commands.get(day) ?? 0,
    };
  });
}

/**
 * Share of new members who stayed. Only confirmed stays and departures count;
 * null when there is nothing confirmed yet.
 */
export function retentionRate(outcome: { retained: number; left: number }): number | null {
  const confirmed = outcome.retained + outcome.left;
  return confirmed > 0 ? Math.round((outcome.retained / confirmed) * 100) : null;
}

/** How many of each kind there are, most common first. */
export function tally(values: string[]): { name: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const value of values) {
    const name = value || "other";
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}
