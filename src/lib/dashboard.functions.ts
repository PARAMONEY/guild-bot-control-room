import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { accessLevel, requireAccess, type AccessLevel } from "./access";
import {
  botSchema,
  caseSchema,
  channelSchema,
  commandSchema,
  giveawaySchema,
  guildInfoSchema,
  leaderboardEntrySchema,
  readStored,
  roleSchema,
  suggestionSchema,
  ticketSchema,
  type BotInfo,
  type ChannelInfo,
  type RoleInfo,
  type CommandInfo,
  type Giveaway,
  type GuildInfo,
  type LeaderboardEntry,
  type ModerationCase,
  type Suggestion,
  type Ticket,
} from "./sync-schema";
import { generateToken, hashToken } from "./token";

export interface ServerSummary {
  id: string;
  name: string;
  iconUrl: string | null;
}

export interface CommandEvent {
  id: string;
  userId: string;
  username: string;
  avatarUrl: string | null;
  command: string;
  occurredAt: string;
}

export interface Snapshot {
  guildId: string;
  syncedAt: string;
  bot: BotInfo | null;
  guild: GuildInfo | null;
  commands: CommandInfo[];
  leaderboard: LeaderboardEntry[];
  cases: ModerationCase[];
  tickets: Ticket[];
  giveaways: Giveaway[];
  suggestions: Suggestion[];
  channels: ChannelInfo[];
  roles: RoleInfo[];
}

export interface Dashboard {
  /** Null when this account has no access at all. */
  access: AccessLevel | null;
  isOwner: boolean;
  /** When the bot last sent anything. */
  botSeenAt: string | null;
  email: string | null;
  servers: ServerSummary[];
  snapshot: Snapshot | null;
  events: CommandEvent[];
  connection: { hint: string; createdAt: string; lastSyncAt: string | null } | null;
}

export const getDashboard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ server: z.string().max(32).nullable() }).parse(d))
  .handler(async ({ data, context }): Promise<Dashboard> => {
    const { supabase, userId } = context;
    const rawEmail: unknown = context.claims["email"];
    const email = typeof rawEmail === "string" ? rawEmail : null;

    let access = await accessLevel(supabase, userId);
    if (!access) {
      // Someone the owner invited gets their access on their first visit.
      const claimed = await supabase.rpc("claim_team_access");
      if (!claimed.error) access = await accessLevel(supabase, userId);
    }
    if (!access) {
      return {
        access: null,
        isOwner: false,
        botSeenAt: null,
        email,
        servers: [],
        snapshot: null,
        events: [],
        connection: null,
      };
    }

    const [list, conn] = await Promise.all([
      supabase.from("server_snapshots").select("guild_id, guild, synced_at").order("guild_id"),
      // Only the owner can read the connection; others get no row.
      supabase
        .from("bot_connections")
        .select("token_hint, created_at, last_sync_at")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);
    if (list.error || conn.error) throw new Error("Could not load the dashboard");

    const servers: ServerSummary[] = list.data.map((row) => {
      const guild = readStored(guildInfoSchema.nullable(), row.guild, null);
      return { id: row.guild_id, name: guild?.name || row.guild_id, iconUrl: guild?.iconUrl ?? null };
    });
    const selected = servers.find((s) => s.id === data.server) ?? servers[0];

    let snapshot: Snapshot | null = null;
    let events: CommandEvent[] = [];
    if (selected) {
      const [snap, ev] = await Promise.all([
        supabase.from("server_snapshots").select("*").eq("guild_id", selected.id).maybeSingle(),
        supabase
          .from("command_events")
          .select("id, user_id, username, avatar_url, command, occurred_at")
          .eq("guild_id", selected.id)
          .order("occurred_at", { ascending: false })
          .order("id")
          .limit(200),
      ]);
      if (snap.error || ev.error) throw new Error("Could not load the server");
      if (snap.data) {
        const row = snap.data;
        snapshot = {
          guildId: row.guild_id,
          syncedAt: row.synced_at,
          bot: readStored(botSchema.nullable(), row.bot, null),
          guild: readStored(guildInfoSchema.nullable(), row.guild, null),
          commands: readStored(z.array(commandSchema), row.commands, []),
          leaderboard: readStored(z.array(leaderboardEntrySchema), row.leaderboard, []),
          cases: readStored(z.array(caseSchema), row.cases, []),
          tickets: readStored(z.array(ticketSchema), row.tickets, []),
          giveaways: readStored(z.array(giveawaySchema), row.giveaways, []),
          suggestions: readStored(z.array(suggestionSchema), row.suggestions, []),
          channels: readStored(z.array(channelSchema), row.channels, []),
          roles: readStored(z.array(roleSchema), row.roles, []),
        };
      }
      events = ev.data.map((e) => ({
        id: e.id,
        userId: e.user_id,
        username: e.username,
        avatarUrl: e.avatar_url,
        command: e.command,
        occurredAt: e.occurred_at,
      }));
    }

    const lastSnapshot = list.data.map((row) => row.synced_at).sort().at(-1) ?? null;
    return {
      access,
      isOwner: access === "admin",
      botSeenAt: conn.data?.last_sync_at ?? lastSnapshot,
      email,
      servers,
      snapshot,
      events,
      connection: conn.data
        ? {
            hint: conn.data.token_hint,
            createdAt: conn.data.created_at,
            lastSyncAt: conn.data.last_sync_at,
          }
        : null,
    };
  });

/** Creates a fresh connection key and retires any earlier one. The key is shown once. */
export const createConnectionKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ token: string }> => {
    const { supabase, userId } = context;
    await requireAccess(supabase, userId, "admin");

    const token = generateToken();
    const tokenHash = await hashToken(token);
    const inserted = await supabase
      .from("bot_connections")
      .insert({ token_hash: tokenHash, token_hint: token.slice(-6), created_by: userId })
      .select("id")
      .single();
    if (inserted.error) throw new Error("Could not create the connection key");
    const removed = await supabase.from("bot_connections").delete().neq("id", inserted.data.id);
    if (removed.error) throw new Error("Could not retire the previous key");
    return { token };
  });
