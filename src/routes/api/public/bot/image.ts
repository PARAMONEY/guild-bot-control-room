import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { authenticateBot } from "@/lib/bot-auth.server";
import { IMAGE_KINDS } from "@/lib/settings-schema";

// Hands the bot its new avatar or banner picture.
export const Route = createFileRoute("/api/public/bot/image")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const auth = await authenticateBot(request);
        if ("error" in auth) return auth.error;
        const parsed = z.object({ kind: z.enum(IMAGE_KINDS) }).safeParse(auth.body);
        if (!parsed.success) {
          return Response.json({ error: "Unexpected payload shape" }, { status: 400 });
        }
        const image = await auth.supabaseAdmin
          .from("brand_images")
          .select("data_url, updated_at")
          .eq("kind", parsed.data.kind)
          .maybeSingle();
        if (image.error) return Response.json({ error: "Server error" }, { status: 500 });
        return Response.json({
          dataUrl: image.data?.data_url ?? null,
          stamp: image.data?.updated_at ?? null,
        });
      },
    },
  },
});
