import { createFileRoute } from "@tanstack/react-router";

import { authenticateBot } from "@/lib/bot-auth.server";
import { cardPreviewPayloadSchema } from "@/lib/welcome-cards";

// The bot add-on sends the picture of a welcome or leave card it was asked to draw.
export const Route = createFileRoute("/api/public/bot/preview")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const auth = await authenticateBot(request);
        if ("error" in auth) return auth.error;
        const { supabaseAdmin } = auth;
        const parsed = cardPreviewPayloadSchema.safeParse(auth.body);
        if (!parsed.success) return Response.json({ error: "Unexpected payload shape" }, { status: 400 });

        // Only a request the bot was actually handed can receive a picture.
        const asked = await supabaseAdmin
          .from("bot_actions")
          .select("id")
          .eq("id", parsed.data.id)
          .eq("kind", "card_preview")
          .eq("status", "sent")
          .maybeSingle();
        if (asked.error) return Response.json({ error: "Server error" }, { status: 500 });
        if (!asked.data) return Response.json({ error: "Unknown request" }, { status: 404 });

        const saved = await supabaseAdmin
          .from("card_previews")
          .upsert({ action_id: parsed.data.id, image: parsed.data.image, warnings: parsed.data.warnings });
        if (saved.error) return Response.json({ error: "Could not save" }, { status: 500 });

        // Previews are throwaway; yesterday's requests take their pictures with them.
        const old = await supabaseAdmin
          .from("bot_actions")
          .delete()
          .eq("kind", "card_preview")
          .lt("created_at", new Date(Date.now() - 24 * 60 * 60_000).toISOString());
        if (old.error) return Response.json({ error: "Could not save" }, { status: 500 });
        return Response.json({ ok: true });
      },
    },
  },
});
