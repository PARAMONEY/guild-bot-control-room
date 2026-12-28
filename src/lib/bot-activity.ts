import { z } from "zod";

// The activities the bot rotates through under its name ("Playing …"). The bot
// keeps the list itself; the dashboard shows it and asks the bot to change it.

export const PRESENCES = ["online", "idle", "dnd", "invisible"] as const;
export type Presence = (typeof PRESENCES)[number];
export const PRESENCE_LABELS: Record<Presence, string> = {
  online: "Online",
  idle: "Idle",
  dnd: "Do Not Disturb",
  invisible: "Invisible",
};

export const MAX_ACTIVITY_TEXT = 128;

/** The bot accepts only https links to Twitch or YouTube for a streaming activity. */
export function isStreamingUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return false;
    const host = url.hostname.toLowerCase();
    return host === "youtube.com" || host.endsWith(".youtube.com") || host === "twitch.tv" || host.endsWith(".twitch.tv");
  } catch {
    return false;
  }
}

export const activitySchema = z.object({
  id: z.string().min(1).max(40),
  text: z.string().max(MAX_ACTIVITY_TEXT).default(""),
  presence: z.enum(PRESENCES).catch("online"),
  streamingUrl: z.string().max(2000).nullable().default(null),
});
export type BotActivity = z.infer<typeof activitySchema>;

/** What the add-on reports about the rotation on every update. */
export const activityStateSchema = z.object({
  /** False when the bot switched the rotation off in its settings. */
  enabled: z.boolean().default(true),
  limit: z.number().int().min(1).max(25).default(10),
  rotationSeconds: z.number().min(0).default(120),
  /** The server whose numbers fill words like {members}. */
  guildId: z.string().max(32).nullable().default(null),
  activities: z.array(activitySchema).max(25).default([]),
  /** What members see under the bot's name right now. */
  showing: z.string().max(200).nullable().default(null),
  status: z.string().max(20).nullable().default(null),
});
export type ActivityState = z.infer<typeof activityStateSchema>;

const textSchema = z.string().trim().min(1, "Write what the bot should show").max(MAX_ACTIVITY_TEXT);
const streamSchema = z
  .string()
  .trim()
  .max(2000)
  .nullable()
  .transform((value) => (value ? value : null))
  .refine((value) => value === null || isStreamingUrl(value), "Use an https link to Twitch or YouTube");
const idSchema = z.string().regex(/^[A-Za-z0-9_-]{1,40}$/);

export const activityRequestSchemas = [
  z.object({ kind: z.literal("activity_add"), text: textSchema, presence: z.enum(PRESENCES), streamingUrl: streamSchema }),
  z.object({ kind: z.literal("activity_edit"), id: idSchema, text: textSchema, presence: z.enum(PRESENCES), streamingUrl: streamSchema }),
  z.object({ kind: z.literal("activity_remove"), id: idSchema, name: z.string().max(MAX_ACTIVITY_TEXT) }),
  z.object({ kind: z.literal("activity_show"), id: idSchema, name: z.string().max(MAX_ACTIVITY_TEXT) }),
  z.object({ kind: z.literal("activity_clear") }),
] as const;

/** Words the bot swaps for live numbers, with an example for the preview. */
export const ACTIVITY_WORDS = [
  { word: "{members}", meaning: "server members", sample: "1,284" },
  { word: "{online}", meaning: "members online", sample: "312" },
  { word: "{channels}", meaning: "channels", sample: "42" },
  { word: "{boosts}", meaning: "server boosts", sample: "14" },
  { word: "{uptime}", meaning: "how long the bot has been running", sample: "3d 4h" },
  { word: "{guilds}", meaning: "servers the bot is in", sample: "1" },
  { word: "{tickets}", meaning: "all tickets", sample: "230" },
  { word: "{openTickets}", meaning: "open tickets", sample: "4" },
  { word: "{closedTickets}", meaning: "closed tickets", sample: "226" },
  { word: "{suggestions}", meaning: "suggestions", sample: "57" },
  { word: "{cases}", meaning: "moderation cases", sample: "89" },
  { word: "{totalMessages}", meaning: "messages the bot has seen", sample: "120,450" },
  { word: "{timesBotStarted}", meaning: "times the bot was started", sample: "12" },
] as const;

/** The text with example numbers filled in; unknown words stay as written, like in the bot. */
export function activityExample(text: string): string {
  let result = text;
  for (const item of ACTIVITY_WORDS) result = result.split(item.word).join(item.sample);
  return result.slice(0, MAX_ACTIVITY_TEXT);
}

export function rotationLabel(seconds: number): string {
  if (seconds < 60) return `${Math.round(seconds)} seconds`;
  if (seconds < 3600) return `${Math.round(seconds / 60)} min`;
  return `${Math.round(seconds / 360) / 10} h`;
}
