import { createFileRoute } from "@tanstack/react-router";

import type { Json } from "@/integrations/supabase/types";
import { syncPayloadSchema } from "@/lib/sync-schema";
import { hashToken } from "@/lib/token";

const MAX_BODY_BYTES = 3_000_000;
const json = (value: unknown) => JSON.parse(JSON.stringify(value)) as NonNullable<Json>;

// Called by the bot add-on. The caller proves itself with the connection key.
export const Route = createFileRoute("/api/public/bot/sync")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const header = request.headers.get("authorization") ?? "";
        const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
        if (!token.startsWith("dsk_") || token.length > 200) {
          return Response.json({ error: "Missing or invalid connection key" }, { status: 401 });
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const tokenHash = await hashToken(token);
        const connection = await supabaseAdmin
          .from("bot_connections")
          .select("id")
          .eq("token_hash", tokenHash)
          .maybeSingle();
        if (connection.error) return Response.json({ error: "Server error" }, { status: 500 });
        if (!connection.data) {
          return Response.json({ error: "Unknown connection key" }, { status: 401 });
        }

        const body = await request.text();
        if (body.length > MAX_BODY_BYTES) {
          return Response.json({ error: "Payload too large" }, { status: 413 });
        }
        let raw: unknown;
        try {
          raw = JSON.parse(body);
        } catch {
          return Response.json({ error: "Body must be JSON" }, { status: 400 });
        }
        const parsed = syncPayloadSchema.safeParse(raw);
        if (!parsed.success) {
          return Response.json({ error: "Unexpected payload shape" }, { status: 400 });
        }
        const payload = parsed.data;
        const now = new Date().toISOString();

        if (payload.guilds.length > 0) {
          const rows = payload.guilds.map((g) => {
            const { leaderboard, cases, tickets, giveaways, suggestions, ...guild } = g;
            return {
              guild_id: g.id,
              bot: json(payload.bot),
              guild: json(guild),
              commands: json(payload.commands),
              leaderboard: json(leaderboard),
              cases: json(cases),
              tickets: json(tickets),
              giveaways: json(giveaways),
              suggestions: json(suggestions),
              synced_at: now,
            };
          });
          const saved = await supabaseAdmin.from("server_snapshots").upsert(rows);
          if (saved.error) return Response.json({ error: "Could not save" }, { status: 500 });
        }

        // Servers the bot is no longer in drop off the dashboard.
        const stale = await supabaseAdmin.from("server_snapshots").delete().lt("synced_at", now);
        if (stale.error) return Response.json({ error: "Could not save" }, { status: 500 });

        if (payload.events.length > 0) {
          const events = await supabaseAdmin.from("command_events").upsert(
            payload.events.map((e) => ({
              event_key: e.key,
              guild_id: e.guildId,
              user_id: e.userId,
              username: e.username,
              avatar_url: e.avatarUrl,
              command: e.command,
              occurred_at: e.occurredAt,
            })),
            { onConflict: "event_key", ignoreDuplicates: true },
          );
          if (events.error) return Response.json({ error: "Could not save" }, { status: 500 });
        }

        await supabaseAdmin
          .from("bot_connections")
          .update({ last_sync_at: now })
          .eq("id", connection.data.id);

        return Response.json({ ok: true, servers: payload.guilds.length });
      },
    },
  },
});
