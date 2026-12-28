import { z } from "zod";

import { activityRequestSchemas } from "./bot-activity";
import { channelCreateSchema, channelUpdateSchema } from "./channels";

// Emojis and the Scam Blocker's blocked pictures: things the bot changes in a
// server when the dashboard asks. Shared by the pages, the server functions and
// the endpoints the bot add-on calls.

export const TOOL_KINDS = [
  "emoji_add",
  "emoji_remove",
  "image_block",
  "image_unblock",
  "image_restore",
  "channel_update",
  "channel_create",
  "activity_add",
  "activity_edit",
  "activity_remove",
  "activity_show",
  "activity_clear",
] as const;
export type ToolKind = (typeof TOOL_KINDS)[number];
export const isToolKind = (value: string): value is ToolKind => (TOOL_KINDS as readonly string[]).includes(value);

/** Discord's own rule: 2 to 32 letters, digits or underscores. */
export const emojiNameSchema = z.string().regex(/^[A-Za-z0-9_]{2,32}$/, "Use 2 to 32 letters, digits or underscores");

/** Turns a file name such as "Party Cat (1).png" into a name Discord accepts. */
export function emojiNameFrom(fileName: string): string {
  const base = fileName.replace(/\.[A-Za-z0-9]+$/, "");
  const cleaned = base.replace(/[^A-Za-z0-9_]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 32);
  return cleaned.length >= 2 ? cleaned : "emoji";
}

/** How many still (and as many animated) emojis a server may have at each boost level. */
export function emojiSlots(boostTier: number): number {
  if (boostTier >= 3) return 250;
  if (boostTier === 2) return 150;
  if (boostTier === 1) return 100;
  return 50;
}

/** Discord refuses emoji files over 256 KB; this is that size as a picture written out in text. */
export const MAX_EMOJI_CHARS = 349_000;
export const MAX_BLOCK_IMAGE_CHARS = 1_500_000;
const pictureSchema = (max: number, formats: string) =>
  z
    .string()
    .max(max, "That picture is too large")
    .regex(new RegExp(`^data:image/(${formats});base64,[A-Za-z0-9+/=]+$`), "Unsupported picture");
export const emojiPictureSchema = pictureSchema(MAX_EMOJI_CHARS, "png|jpeg|webp|gif");
export const blockPictureSchema = pictureSchema(MAX_BLOCK_IMAGE_CHARS, "png|jpeg|webp|gif");

export const emojiSchema = z.object({
  id: z.string().min(1).max(32),
  name: z.string().max(32).default(""),
  animated: z.boolean().default(false),
  url: z.string().max(300).default(""),
});
export type EmojiInfo = z.infer<typeof emojiSchema>;

export const blockedImageSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().max(80).default(""),
  /** One of the well-known scam pictures the bot ships with. */
  starter: z.boolean().default(false),
  /** False for a starter picture that was switched off in this server. */
  active: z.boolean().default(true),
  preview: z
    .string()
    .max(40_000)
    .regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]*$/)
    .or(z.literal(""))
    .default(""),
});
export type BlockedImage = z.infer<typeof blockedImageSchema>;

export const imageFilterSummarySchema = z.object({
  total: z.number().default(0),
  custom: z.number().default(0),
  limit: z.number().default(500),
  maxImageSizeMB: z.number().default(25),
});
export type ImageFilterSummary = z.infer<typeof imageFilterSummarySchema>;

/** What the add-on sends when a server's blocked pictures changed. */
export const galleryPayloadSchema = imageFilterSummarySchema.extend({
  guildId: z.string().regex(/^\d{1,32}$/),
  entries: z.array(blockedImageSchema).max(120),
});

/** What a request tells the bot. Pictures travel as text and are cleared once the bot answers. */
export const toolRequestSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("emoji_add"), name: emojiNameSchema, image: emojiPictureSchema }),
  z.object({ kind: z.literal("emoji_remove"), id: z.string().regex(/^\d{1,32}$/), name: z.string().max(32) }),
  z.object({ kind: z.literal("image_block"), name: z.string().trim().min(1).max(80), image: blockPictureSchema }),
  z.object({ kind: z.literal("image_unblock"), id: z.string().min(1).max(64), name: z.string().max(80) }),
  z.object({ kind: z.literal("image_restore"), id: z.string().min(1).max(64), name: z.string().max(80) }),
  channelUpdateSchema,
  channelCreateSchema,
  ...activityRequestSchemas,
]);
export type ToolRequest = z.infer<typeof toolRequestSchema>;

/** At most this many requests may wait for the bot per server, so a slip never floods it. */
export const MAX_WAITING_TOOLS = 25;
/** The bot is handed this many requests at a time; the rest wait for its next visit. */
export const ACTIONS_PER_POLL = 20;

/** The name a request is listed under. */
export function requestLabel(request: ToolRequest): string {
  if (request.kind === "activity_clear") return "All activities";
  if (request.kind === "activity_add" || request.kind === "activity_edit") return request.text;
  return request.name;
}

export const TOOL_LABELS: Record<ToolKind, string> = {
  emoji_add: "Add emoji",
  emoji_remove: "Remove emoji",
  image_block: "Block picture",
  image_unblock: "Unblock picture",
  image_restore: "Block picture again",
  channel_update: "Change channel",
  channel_create: "Create channel",
  activity_add: "Add activity",
  activity_edit: "Change activity",
  activity_remove: "Remove activity",
  activity_show: "Show activity now",
  activity_clear: "Clear activities",
};
