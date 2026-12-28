import { createFileRoute } from "@tanstack/react-router";

import { authenticateBot } from "@/lib/bot-auth.server";
import { galleryPayloadSchema } from "@/lib/server-tools";

// The bot add-on sends a server's blocked pictures here whenever they change.
export const Route = createFileRoute("/api/public/bot/gallery")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const auth = await authenticateBot(request);
        if ("error" in auth) return auth.error;
        const { supabaseAdmin } = auth;
        const parsed = galleryPayloadSchema.safeParse(auth.body);
        if (!parsed.success) return Response.json({ error: "Unexpected payload shape" }, { status: 400 });
        const { guildId, entries, ...summary } = parsed.data;

        const rows = entries.map((entry, position) => ({
          guild_id: guildId,
          image_id: entry.id,
          name: entry.name,
          starter: entry.starter,
          active: entry.active,
          preview: entry.preview,
          position,
        }));
        if (rows.length > 0) {
          const saved = await supabaseAdmin.from("blocked_images").upsert(rows);
          if (saved.error) return Response.json({ error: "Could not save" }, { status: 500 });
        }
        // Pictures that are no longer in the bot's list drop off.
        let gone = supabaseAdmin.from("blocked_images").delete().eq("guild_id", guildId);
        if (rows.length > 0) gone = gone.not("image_id", "in", `(${rows.map((row) => `"${row.image_id.replace(/[^A-Za-z0-9_-]/g, "")}"`).join(",")})`);
        const removed = await gone;
        if (removed.error) return Response.json({ error: "Could not save" }, { status: 500 });

        const noted = await supabaseAdmin.from("server_snapshots").update({ image_filter: summary }).eq("guild_id", guildId);
        if (noted.error) return Response.json({ error: "Could not save" }, { status: 500 });
        return Response.json({ ok: true });
      },
    },
  },
});
