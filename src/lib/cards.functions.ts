import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";

import { requireAccess } from "./access";
import { ACTION_TIMEOUT_MS, actionState, type ActionState } from "./panels";
import { readStored } from "./sync-schema";
import { cardPreviewRequestSchema, cardTarget } from "./welcome-cards";

const requestSchema = cardPreviewRequestSchema.extend({ server: z.string().regex(/^\d{1,32}$/) });

/** Asks the bot to draw a card, saved or not, so a design can be seen before it goes live. */
export const requestCardPreview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => requestSchema.parse(d))
  .handler(async ({ data, context }): Promise<{ ok: true; id: string } | { ok: false; message: string }> => {
    const { supabase, userId } = context;
    await requireAccess(supabase, userId, "editor");
    const snapshot = await supabase.from("server_snapshots").select("guild_id").eq("guild_id", data.server).maybeSingle();
    if (snapshot.error) throw new Error("Could not check the server");
    if (!snapshot.data) return { ok: false, message: "Your bot isn't in that server." };

    const waiting = await supabase
      .from("bot_actions")
      .select("id", { count: "exact", head: true })
      .eq("guild_id", data.server)
      .eq("kind", "card_preview")
      .in("status", ["pending", "sent"])
      .gt("created_at", new Date(Date.now() - ACTION_TIMEOUT_MS).toISOString());
    if (waiting.error) throw new Error("Could not check earlier requests");
    if ((waiting.count ?? 0) >= 3) return { ok: false, message: "Your bot is still drawing earlier previews. Try again in a moment." };

    const added = await supabase
      .from("bot_actions")
      .insert({
        kind: "card_preview",
        guild_id: data.server,
        panel: cardTarget(data.target).label,
        payload: JSON.parse(JSON.stringify({ target: data.target, design: data.design })) as NonNullable<Json>,
        requested_by: userId,
      })
      .select("id")
      .single();
    if (added.error) throw new Error("Could not send that to the bot");
    return { ok: true, id: added.data.id };
  });

export interface CardPreview {
  state: ActionState;
  /** The bot's reason when it could not draw the card. */
  message: string;
  image: string | null;
  warnings: string[];
}

export const getCardPreview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string() }).parse(d))
  .handler(async ({ data, context }): Promise<CardPreview | null> => {
    const { supabase, userId } = context;
    await requireAccess(supabase, userId, "viewer");
    if (!z.string().uuid().safeParse(data.id).success) return null;
    const [action, picture] = await Promise.all([
      supabase.from("bot_actions").select("status, message, created_at").eq("id", data.id).eq("kind", "card_preview").maybeSingle(),
      supabase.from("card_previews").select("image, warnings").eq("action_id", data.id).maybeSingle(),
    ]);
    if (action.error || picture.error) throw new Error("Could not load the preview");
    if (!action.data) return null;
    return {
      state: actionState(action.data.status, action.data.created_at, Date.now()),
      message: action.data.message,
      image: picture.data?.image ?? null,
      warnings: picture.data ? readStored(z.array(z.string()), picture.data.warnings, []) : [],
    };
  });
