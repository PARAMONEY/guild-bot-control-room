import { createFileRoute } from "@tanstack/react-router";

import { authenticateBot } from "@/lib/bot-auth.server";
import { ACTION_TIMEOUT_MS } from "@/lib/panels";
import { ACTIONS_PER_POLL } from "@/lib/server-tools";
import { settingsPollSchema } from "@/lib/settings-schema";

// The bot add-on asks here, a few times a minute, whether anything changed in the
// dashboard, and reports back whether it could apply the last changes.
export const Route = createFileRoute("/api/public/bot/settings")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const auth = await authenticateBot(request);
        if ("error" in auth) return auth.error;
        const { supabaseAdmin } = auth;
        const parsed = settingsPollSchema.safeParse(auth.body);
        if (!parsed.success) {
          return Response.json({ error: "Unexpected payload shape" }, { status: 400 });
        }

        if (parsed.data.reports.length > 0) {
          const reportedAt = new Date().toISOString();
          const saved = await supabaseAdmin.from("apply_reports").upsert(
            parsed.data.reports.map((r) => ({
              key: r.key,
              ok: r.ok,
              issues: r.issues,
              reported_at: reportedAt,
            })),
          );
          if (saved.error) return Response.json({ error: "Could not save" }, { status: 500 });
        }

        // What the bot did with the panels it was asked to post.
        for (const result of parsed.data.actionResults) {
          const updated = await supabaseAdmin
            .from("bot_actions")
            .update({
              status: result.ok ? "done" : "failed",
              message: result.message,
              finished_at: new Date().toISOString(),
            })
            .eq("id", result.id)
            .eq("status", "sent");
          if (updated.error) return Response.json({ error: "Could not save" }, { status: 500 });
        }
        if (parsed.data.actionResults.length > 0) {
          // Uploaded pictures are only needed until the bot has used them. Channel
          // changes keep their few words: they count towards Discord's rename limit.
          const cleared = await supabaseAdmin
            .from("bot_actions")
            .update({ payload: {} })
            .in("id", parsed.data.actionResults.map((result) => result.id))
            .in("status", ["done", "failed"])
            .not("kind", "like", "channel_%");
          if (cleared.error) return Response.json({ error: "Could not save" }, { status: 500 });
        }

        // Hand each waiting request to the bot once; stale ones are left to expire.
        let actions: { id: string; kind: string; guildId: string; channelId: string | null; panel: string | null; payload: unknown }[] = [];
        if (parsed.data.actions) {
          // Oldest first and only as many as the bot takes at once; the rest stay waiting.
          const next = await supabaseAdmin
            .from("bot_actions")
            .select("id")
            .eq("status", "pending")
            .gt("created_at", new Date(Date.now() - ACTION_TIMEOUT_MS).toISOString())
            .order("created_at")
            .order("id")
            .limit(ACTIONS_PER_POLL);
          if (next.error) return Response.json({ error: "Server error" }, { status: 500 });
          const claimed = await supabaseAdmin
            .from("bot_actions")
            .update({ status: "sent" })
            .eq("status", "pending")
            .in("id", next.data.map((row) => row.id))
            .select("id, kind, guild_id, channel_id, panel, payload, created_at");
          if (claimed.error) return Response.json({ error: "Server error" }, { status: 500 });
          actions = [...claimed.data].sort((a, b) => a.created_at.localeCompare(b.created_at)).map((row) => ({
            id: row.id,
            kind: row.kind,
            guildId: row.guild_id,
            channelId: row.channel_id,
            panel: row.panel,
            payload: row.payload,
          }));
        }

        const current = await supabaseAdmin
          .from("bot_settings")
          .select("revision, branding, nickname, disabled_commands")
          .eq("id", 1)
          .single();
        if (current.error) return Response.json({ error: "Server error" }, { status: 500 });
        if (current.data.revision === parsed.data.revision) {
          return Response.json({ revision: current.data.revision, changed: false, actions });
        }

        const [modules, images] = await Promise.all([
          supabaseAdmin.from("module_settings").select("module, document"),
          supabaseAdmin.from("brand_images").select("kind, updated_at"),
        ]);
        if (modules.error || images.error) {
          return Response.json({ error: "Server error" }, { status: 500 });
        }
        const stamp = (kind: string) =>
          images.data.find((row) => row.kind === kind)?.updated_at ?? null;

        return Response.json({
          revision: current.data.revision,
          changed: true,
          actions,
          settings: {
            branding: current.data.branding,
            nickname: current.data.nickname,
            disabledCommands: current.data.disabled_commands,
            modules: Object.fromEntries(modules.data.map((row) => [row.module, row.document])),
            images: { avatar: stamp("avatar"), banner: stamp("banner") },
          },
        });
      },
    },
  },
});
