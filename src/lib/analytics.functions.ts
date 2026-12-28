import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

import { requireAccess } from "./access";
import { EMPTY_ANALYTICS, analyticsSchema, readStored, type Analytics } from "./sync-schema";

const usageSchema = z.object({
  total: z.number().default(0),
  users: z.number().default(0),
  daily: z.array(z.object({ day: z.string(), uses: z.number() })).default([]),
  top: z.array(z.object({ command: z.string(), uses: z.number() })).default([]),
});
export type CommandUsage = z.infer<typeof usageSchema>;
const NO_USAGE: CommandUsage = { total: 0, users: 0, daily: [], top: [] };

export interface AnalyticsReport {
  /** Null until the bot has sent this server's statistics. */
  analytics: Analytics | null;
  usage: CommandUsage;
}

export const getAnalytics = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ server: z.string().max(32).nullable(), days: z.number().int().min(1).max(365) }).parse(d),
  )
  .handler(async ({ data, context }): Promise<AnalyticsReport> => {
    const { supabase, userId } = context;
    await requireAccess(supabase, userId, "viewer");
    if (!data.server || !/^\d{1,32}$/.test(data.server)) return { analytics: null, usage: NO_USAGE };

    const [snapshot, usage] = await Promise.all([
      supabase.from("server_snapshots").select("analytics").eq("guild_id", data.server).maybeSingle(),
      supabase.rpc("command_usage", { _guild: data.server, _days: data.days }),
    ]);
    if (snapshot.error || usage.error) throw new Error("Could not load the analytics");
    return {
      analytics: snapshot.data ? readStored(analyticsSchema, snapshot.data.analytics, EMPTY_ANALYTICS) : null,
      usage: readStored(usageSchema, usage.data, NO_USAGE),
    };
  });
