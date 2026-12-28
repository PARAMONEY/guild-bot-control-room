import { createFileRoute } from "@tanstack/react-router";

import type { Json } from "@/integrations/supabase/types";
import { syncPayloadSchema } from "@/lib/sync-schema";
import { authenticateBot } from "@/lib/bot-auth.server";

const json = (value: unknown) => JSON.parse(JSON.stringify(value)) as NonNullable<Json>;

// Called by the bot add-on. The caller proves itself with the connection key.
export const Route = createFileRoute("/api/public/bot/sync")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const auth = await authenticateBot(request);
        if ("error" in auth) return auth.error;
        const { supabaseAdmin, connectionId, body: raw } = auth;
        const parsed = syncPayloadSchema.safeParse(raw);
        if (!parsed.success) {
          return Response.json({ error: "Unexpected payload shape" }, { status: 400 });
        }
        const payload = parsed.data;
        const now = new Date().toISOString();

        if (payload.guilds.length > 0) {
          const rows = payload.guilds.map((g) => {
            const { leaderboard, cases, tickets, giveaways, suggestions, analytics, channels, roles, emojis, ...guild } = g;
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
              analytics: json(analytics),
              channels: json(channels),
              roles: json(roles),
              emojis: json(emojis),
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

        // The live bot is the source of truth for its commands and standard settings.
        if (payload.commands.length > 0) {
          const names = payload.commands.map((c) => c.name);
          const catalog = await supabaseAdmin.from("command_catalog").upsert(
            payload.commands.map((c) => ({
              name: c.name,
              description: c.description,
              subcommands: json(c.subcommands),
              locked: c.locked,
            })),
          );
          if (catalog.error) return Response.json({ error: "Could not save" }, { status: 500 });
          const quoted = names.map((n) => `"${n.replace(/["\\]/g, "")}"`).join(",");
          await supabaseAdmin.from("command_catalog").delete().not("name", "in", `(${quoted})`);
        }
        if (payload.defaults && payload.defaults.length > 0) {
          const defaults = await supabaseAdmin.from("module_defaults").upsert(
            payload.defaults.map((d) => ({
              module: d.module,
              label: d.label,
              document: json(d.document),
              updated_at: now,
            })),
          );
          if (defaults.error) return Response.json({ error: "Could not save" }, { status: 500 });
        }

        if (payload.activity) {
          const activity = await supabaseAdmin.from("bot_activity").upsert({ id: 1, state: json(payload.activity), synced_at: now });
          if (activity.error) return Response.json({ error: "Could not save" }, { status: 500 });
        }

        await supabaseAdmin
          .from("bot_connections")
          .update({ last_sync_at: now })
          .eq("id", connectionId);

        return Response.json({ ok: true, servers: payload.guilds.length });
      },
    },
  },
});
