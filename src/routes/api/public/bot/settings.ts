import { createFileRoute } from "@tanstack/react-router";

import { authenticateBot } from "@/lib/bot-auth.server";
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

        const current = await supabaseAdmin
          .from("bot_settings")
          .select("revision, branding, nickname, disabled_commands")
          .eq("id", 1)
          .single();
        if (current.error) return Response.json({ error: "Server error" }, { status: 500 });
        if (current.data.revision === parsed.data.revision) {
          return Response.json({ revision: current.data.revision, changed: false });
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
