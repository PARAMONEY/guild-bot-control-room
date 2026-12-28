import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

import { requireAccess } from "./access";
import { ACTION_TIMEOUT_MS } from "./panels";
import {
  MAX_WAITING_TOOLS,
  TOOL_KINDS,
  blockedImageSchema,
  emojiSchema,
  emojiSlots,
  imageFilterSummarySchema,
  isToolKind,
  toolRequestSchema,
  type BlockedImage,
  type EmojiInfo,
  type ImageFilterSummary,
  type ToolKind,
} from "./server-tools";
import { moduleDocumentSchema } from "./settings-schema";
import { guildInfoSchema, readStored } from "./sync-schema";

export interface ToolAction {
  id: string;
  kind: ToolKind;
  /** The emoji or picture the request is about. */
  name: string;
  status: string;
  message: string;
  createdAt: string;
}

export interface ServerTools {
  emojis: EmojiInfo[];
  /** Still and animated emojis each get this many places. */
  emojiSlots: number;
  images: BlockedImage[];
  filter: ImageFilterSummary;
  /** False until the bot has sent this server's blocked pictures once. */
  filterKnown: boolean;
  /** Whether the bot deletes messages with these pictures at all. */
  filterEnabled: boolean;
  actions: ToolAction[];
}

const EMPTY: ServerTools = {
  emojis: [],
  emojiSlots: emojiSlots(0),
  images: [],
  filter: imageFilterSummarySchema.parse({}),
  filterKnown: false,
  filterEnabled: true,
  actions: [],
};

export const getServerTools = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ server: z.string().max(32).nullable() }).parse(d))
  .handler(async ({ data, context }): Promise<ServerTools> => {
    const { supabase, userId } = context;
    await requireAccess(supabase, userId, "viewer");
    if (!data.server || !/^\d{1,32}$/.test(data.server)) return EMPTY;

    const [snapshot, images, actions, saved, standard] = await Promise.all([
      supabase.from("server_snapshots").select("guild, emojis, image_filter").eq("guild_id", data.server).maybeSingle(),
      supabase
        .from("blocked_images")
        .select("image_id, name, starter, active, preview")
        .eq("guild_id", data.server)
        .order("position")
        .order("image_id")
        .limit(120),
      supabase
        .from("bot_actions")
        .select("id, kind, panel, status, message, created_at")
        .eq("guild_id", data.server)
        .in("kind", [...TOOL_KINDS])
        .order("created_at", { ascending: false })
        .limit(30),
      supabase.from("module_settings").select("document").eq("module", "moderation").maybeSingle(),
      supabase.from("module_defaults").select("document").eq("module", "moderation").maybeSingle(),
    ]);
    if (snapshot.error || images.error || actions.error || saved.error || standard.error) throw new Error("Could not load this page");
    if (!snapshot.data) return EMPTY;

    const guild = readStored(guildInfoSchema.nullable(), snapshot.data.guild, null);
    const summary = imageFilterSummarySchema.safeParse(snapshot.data.image_filter);
    const filterKnown =
      typeof snapshot.data.image_filter === "object" &&
      snapshot.data.image_filter !== null &&
      "total" in snapshot.data.image_filter;
    const moderation = readStored(moduleDocumentSchema, (saved.data ?? standard.data)?.document, {});
    const rule = moderation["ImageFilter"];
    const filterEnabled = !(typeof rule === "object" && rule !== null && !Array.isArray(rule) && rule["Enabled"] === false);
    return {
      emojis: readStored(z.array(emojiSchema), snapshot.data.emojis, []),
      emojiSlots: emojiSlots(guild?.boostTier ?? 0),
      images: images.data.flatMap((row) => {
        const parsed = blockedImageSchema.safeParse({ ...row, id: row.image_id });
        return parsed.success ? [parsed.data] : [];
      }),
      filter: summary.success ? summary.data : EMPTY.filter,
      filterKnown,
      filterEnabled,
      actions: actions.data.flatMap((row) =>
        isToolKind(row.kind)
          ? [{ id: row.id, kind: row.kind, name: row.panel ?? "", status: row.status, message: row.message, createdAt: row.created_at }]
          : [],
      ),
    };
  });

const requestSchema = z.object({ server: z.string().regex(/^\d{1,32}$/), request: toolRequestSchema });

export const requestTool = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => requestSchema.parse(d))
  .handler(async ({ data, context }): Promise<{ ok: boolean; message: string }> => {
    const { supabase, userId } = context;
    await requireAccess(supabase, userId, "editor");
    const refuse = (message: string) => ({ ok: false, message });
    const { request } = data;

    const snapshot = await supabase.from("server_snapshots").select("emojis").eq("guild_id", data.server).maybeSingle();
    if (snapshot.error) throw new Error("Could not check the server");
    if (!snapshot.data) return refuse("Your bot isn't in that server.");

    if (request.kind === "emoji_add" || request.kind === "emoji_remove") {
      const emojis = readStored(z.array(emojiSchema), snapshot.data.emojis, []);
      if (request.kind === "emoji_remove" && !emojis.some((emoji) => emoji.id === request.id)) {
        return refuse("That emoji is no longer in the server.");
      }
      if (request.kind === "emoji_add" && emojis.some((emoji) => emoji.name.toLowerCase() === request.name.toLowerCase())) {
        return refuse(`This server already has an emoji called ${request.name}. Choose another name.`);
      }
    } else if (request.kind !== "image_block") {
      const known = await supabase
        .from("blocked_images")
        .select("starter, active")
        .eq("guild_id", data.server)
        .eq("image_id", request.id)
        .maybeSingle();
      if (known.error) throw new Error("Could not check the picture");
      if (!known.data) return refuse("That picture is no longer in the list.");
      if (request.kind === "image_restore" && (!known.data.starter || known.data.active)) {
        return refuse("That picture is already being blocked.");
      }
    }

    const waiting = await supabase
      .from("bot_actions")
      .select("id", { count: "exact", head: true })
      .eq("guild_id", data.server)
      .in("kind", [...TOOL_KINDS])
      .in("status", ["pending", "sent"])
      .gt("created_at", new Date(Date.now() - ACTION_TIMEOUT_MS).toISOString());
    if (waiting.error) throw new Error("Could not check earlier requests");
    if ((waiting.count ?? 0) >= MAX_WAITING_TOOLS) {
      return refuse("Your bot is still working on earlier requests. Try again in a moment.");
    }

    const { kind, ...payload } = request;
    const added = await supabase.from("bot_actions").insert({
      kind,
      guild_id: data.server,
      panel: request.name.slice(0, 64),
      payload,
      requested_by: userId,
    });
    if (added.error) throw new Error("Could not send that to the bot");
    return { ok: true, message: "" };
  });
