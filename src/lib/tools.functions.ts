import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";

import { requireAccess } from "./access";
import { activityStateSchema, type ActivityState } from "./bot-activity";
import { RENAME_WINDOW_MS, channelAbilities, channelNameFor, channelNameProblem, renameWaitMinutes, type ChannelChanges } from "./channels";
import { ACTION_TIMEOUT_MS } from "./panels";
import {
  MAX_WAITING_TOOLS,
  TOOL_KINDS,
  blockedImageSchema,
  emojiSchema,
  emojiSlots,
  imageFilterSummarySchema,
  isToolKind,
  requestLabel,
  toolRequestSchema,
  type BlockedImage,
  type EmojiInfo,
  type ImageFilterSummary,
  type ToolKind,
} from "./server-tools";
import { moduleDocumentSchema } from "./settings-schema";
import { channelSchema, guildInfoSchema, readStored } from "./sync-schema";

export interface ToolAction {
  id: string;
  kind: ToolKind;
  /** The emoji or picture the request is about. */
  name: string;
  /** The channel a channel change is about. */
  target: string | null;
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
        .select("id, kind, panel, channel_id, status, message, created_at")
        .eq("guild_id", data.server)
        .in("kind", [...TOOL_KINDS])
        .order("created_at", { ascending: false })
        .limit(60),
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
          ? [{ id: row.id, kind: row.kind, name: row.panel ?? "", target: row.channel_id, status: row.status, message: row.message, createdAt: row.created_at }]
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

    const snapshot = await supabase.from("server_snapshots").select("emojis, channels").eq("guild_id", data.server).maybeSingle();
    if (snapshot.error) throw new Error("Could not check the server");
    if (!snapshot.data) return refuse("Your bot isn't in that server.");

    let payload: Record<string, unknown>;
    let channelId: string | null = null;
    if (request.kind === "channel_update" || request.kind === "channel_create") {
      const channels = readStored(z.array(channelSchema), snapshot.data.channels, []);
      const isCategory = (id: string) => channels.some((channel) => channel.id === id && channel.kind === "category");
      if (request.kind === "channel_create") {
        const name = channelNameFor(request.type, request.name);
        const problem = channelNameProblem(name);
        if (problem) return refuse(problem);
        const categoryId = request.type === "category" ? null : request.categoryId;
        if (categoryId && !isCategory(categoryId)) return refuse("That category is no longer in the server.");
        payload = { type: request.type, name, categoryId };
      } else {
        const channel = channels.find((item) => item.id === request.id);
        if (!channel) return refuse("That channel is no longer in the server.");
        if (!channel.editable) return refuse("Your bot isn't allowed to change that channel. Give its role Manage Channels there.");
        const can = channelAbilities(channel.kind);
        const asked = request.changes;
        const changes: ChannelChanges = {};
        if (asked.name !== undefined) {
          const name = channelNameFor(channel.kind, asked.name);
          const problem = channelNameProblem(name);
          if (problem) return refuse(problem);
          if (name !== channel.name) changes.name = name;
        }
        if (asked.topic !== undefined && can.topic && asked.topic !== channel.topic) changes.topic = asked.topic;
        if (asked.slowMode !== undefined && can.slowMode && asked.slowMode !== channel.slowMode) changes.slowMode = asked.slowMode;
        if (asked.ageRestricted !== undefined && can.ageRestricted && asked.ageRestricted !== channel.ageRestricted) {
          changes.ageRestricted = asked.ageRestricted;
        }
        if (asked.userLimit !== undefined && can.userLimit && asked.userLimit !== channel.userLimit) changes.userLimit = asked.userLimit;
        if (asked.categoryId !== undefined && can.category && asked.categoryId !== channel.parentId) {
          if (asked.categoryId && !isCategory(asked.categoryId)) return refuse("That category is no longer in the server.");
          changes.categoryId = asked.categoryId;
        }
        if (Object.keys(changes).length === 0) return refuse("Nothing changed — the channel already looks like that.");

        if (changes.name !== undefined || changes.topic !== undefined) {
          const earlier = await supabase
            .from("bot_actions")
            .select("payload, created_at")
            .eq("guild_id", data.server)
            .eq("channel_id", channel.id)
            .eq("kind", "channel_update")
            .in("status", ["pending", "sent", "done"])
            .gt("created_at", new Date(Date.now() - RENAME_WINDOW_MS).toISOString());
          if (earlier.error) throw new Error("Could not check earlier requests");
          const times = earlier.data.flatMap((row) => {
            const before = typeof row.payload === "object" && row.payload !== null && !Array.isArray(row.payload) ? row.payload["changes"] : null;
            const renamed = typeof before === "object" && before !== null && !Array.isArray(before) && ("name" in before || "topic" in before);
            return renamed ? [Date.parse(row.created_at)] : [];
          });
          const wait = renameWaitMinutes(times, Date.now());
          if (wait !== null) {
            return refuse(
              `Discord lets a channel's name and topic change only twice every 10 minutes. Try #${channel.name} again in about ${wait} ${wait === 1 ? "minute" : "minutes"}.`,
            );
          }
        }
        channelId = channel.id;
        payload = { id: channel.id, changes };
      }
    } else if (
      request.kind === "activity_add" ||
      request.kind === "activity_edit" ||
      request.kind === "activity_remove" ||
      request.kind === "activity_show" ||
      request.kind === "activity_clear"
    ) {
      const stored = await supabase.from("bot_activity").select("state").eq("id", 1).maybeSingle();
      if (stored.error) throw new Error("Could not check the bot's activities");
      const state = stored.data ? activityStateSchema.safeParse(stored.data.state) : null;
      if (!state?.success) return refuse("Your bot hasn't sent its activities yet. It needs the newest add-on file.");
      if (!state.data.enabled) return refuse("Bot activity is switched off. Switch it on in the settings on this page first.");
      const has = (id: string) => state.data.activities.some((activity) => activity.id === id);
      if (request.kind === "activity_add" && state.data.activities.length >= state.data.limit) {
        return refuse(`Your bot keeps at most ${state.data.limit} activities. Remove one before adding another.`);
      }
      if ((request.kind === "activity_edit" || request.kind === "activity_remove" || request.kind === "activity_show") && !has(request.id)) {
        return refuse("That activity is no longer in the list.");
      }
      if (request.kind === "activity_clear" && state.data.activities.length === 0) return refuse("There are no activities to clear.");
      const { kind: _kind, ...rest } = request;
      payload = rest;
    } else if (request.kind === "emoji_add" || request.kind === "emoji_remove") {
      const emojis = readStored(z.array(emojiSchema), snapshot.data.emojis, []);
      if (request.kind === "emoji_remove" && !emojis.some((emoji) => emoji.id === request.id)) {
        return refuse("That emoji is no longer in the server.");
      }
      if (request.kind === "emoji_add" && emojis.some((emoji) => emoji.name.toLowerCase() === request.name.toLowerCase())) {
        return refuse(`This server already has an emoji called ${request.name}. Choose another name.`);
      }
      const { kind: _kind, ...rest } = request;
      payload = rest;
    } else {
      if (request.kind !== "image_block") {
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
      const { kind: _kind, ...rest } = request;
      payload = rest;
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

    const added = await supabase.from("bot_actions").insert({
      kind: request.kind,
      guild_id: data.server,
      channel_id: channelId,
      panel: [...requestLabel(request)].slice(0, 60).join(""),
      payload: payload as NonNullable<Json>,
      requested_by: userId,
    });
    if (added.error) throw new Error("Could not send that to the bot");
    return { ok: true, message: "" };
  });

export interface BotActivityView {
  /** False until a bot with a new enough add-on has reported its activities. */
  known: boolean;
  state: ActivityState;
  syncedAt: string | null;
}

export const getBotActivity = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<BotActivityView> => {
    const { supabase, userId } = context;
    await requireAccess(supabase, userId, "viewer");
    const stored = await supabase.from("bot_activity").select("state, synced_at").eq("id", 1).maybeSingle();
    if (stored.error) throw new Error("Could not load the bot's activities");
    const parsed = stored.data ? activityStateSchema.safeParse(stored.data.state) : null;
    return {
      known: Boolean(parsed?.success),
      state: parsed?.success ? parsed.data : activityStateSchema.parse({}),
      syncedAt: stored.data?.synced_at ?? null,
    };
  });
