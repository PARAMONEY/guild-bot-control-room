import { z } from "zod";

// Channels and categories the bot changes in Discord when the dashboard asks.
// Shared by the page, the server functions and the tests.

export const CHANNEL_TYPES = ["text", "voice", "category", "announcement", "forum", "stage"] as const;
export type ChannelType = (typeof CHANNEL_TYPES)[number];
export const isChannelType = (value: string): value is ChannelType => (CHANNEL_TYPES as readonly string[]).includes(value);

/** Kinds that can be made from the dashboard; the others need a community server. */
export const CREATABLE_TYPES = ["text", "voice", "category", "announcement", "forum"] as const;

export const CHANNEL_TYPE_LABELS: Record<ChannelType, string> = {
  text: "Text channel",
  voice: "Voice channel",
  category: "Category",
  announcement: "Announcement channel",
  forum: "Forum",
  stage: "Stage",
};

export const MAX_CHANNEL_NAME = 100;
export const MAX_TOPIC = 1024;
/** Seconds members must wait between messages; Discord allows up to six hours. */
export const SLOW_MODES = [0, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 21600] as const;
export const MAX_USER_LIMIT = 99;

/** What each kind of channel lets you change besides its name. */
export function channelAbilities(kind: string) {
  return {
    topic: kind === "text" || kind === "announcement" || kind === "forum",
    slowMode: kind === "text" || kind === "forum",
    ageRestricted: kind !== "category",
    category: kind !== "category",
    userLimit: kind === "voice" || kind === "stage",
  };
}

/**
 * The name Discord will store. Text and announcement channels are written in small
 * letters with hyphens instead of spaces; voice channels and categories keep theirs.
 */
export function channelNameFor(kind: string, raw: string): string {
  const trimmed = raw.replace(/\s+/g, " ").trim();
  if (kind !== "text" && kind !== "announcement") return trimmed;
  return trimmed.toLowerCase().replace(/ /g, "-").replace(/-{2,}/g, "-");
}

export function channelNameProblem(name: string): string | null {
  if (name.length === 0) return "Give it a name.";
  if ([...name].length > MAX_CHANNEL_NAME) return `Names can have up to ${MAX_CHANNEL_NAME} characters.`;
  return null;
}

export const SEPARATORS = [
  { value: "・", label: "・ dot" },
  { value: "│", label: "│ line" },
  { value: "┃", label: "┃ thick line" },
  { value: "-", label: "- hyphen" },
  { value: " ", label: "space" },
  { value: "", label: "nothing" },
] as const;

const EMOJI = "(?:\\p{Regional_Indicator}{2}|[#*0-9]\\uFE0F?\\u20E3|\\p{Extended_Pictographic}(?:\\uFE0F|\\p{Emoji_Modifier})?(?:\\u200D\\p{Extended_Pictographic}(?:\\uFE0F|\\p{Emoji_Modifier})?)*)";
const DIVIDER = "[・│┃|︱:\\-\\s]*";
const LEADING = new RegExp(`^(${EMOJI})${DIVIDER}`, "u");
const TRAILING = new RegExp(`${DIVIDER}(${EMOJI})$`, "u");

/** Splits "💬・general" into its emoji and the plain name. */
export function splitDecoration(name: string): { emoji: string; plain: string } {
  const front = LEADING.exec(name);
  if (front?.[1] && front[0].length < name.length) return { emoji: front[1], plain: name.slice(front[0].length) };
  const back = TRAILING.exec(name);
  if (back?.[1] && back[0].length < name.length) return { emoji: back[1], plain: name.slice(0, name.length - back[0].length) };
  return { emoji: "", plain: name };
}

export interface Decoration {
  emoji: string;
  separator: string;
  position: "front" | "end";
  /** Swap an emoji the name already has instead of adding a second one. */
  replace: boolean;
}

/** Puts an emoji on a channel name, such as "general" → "💬・general". */
export function decorateName(kind: string, name: string, style: Decoration): string {
  const plain = style.replace ? splitDecoration(name).plain : name;
  // A space would turn into a hyphen in a text channel, so use the hyphen it becomes.
  const textLike = kind === "text" || kind === "announcement";
  const separator = style.separator === " " && textLike ? "-" : style.separator;
  const joined = style.position === "front" ? `${style.emoji}${separator}${plain}` : `${plain}${separator}${style.emoji}`;
  return channelNameFor(kind, joined);
}

/** Discord lets a channel's name and topic change only twice every ten minutes. */
export const RENAME_WINDOW_MS = 10 * 60_000;
export const RENAMES_PER_WINDOW = 2;

/** Null when the channel can be renamed now, else how many minutes to wait. */
export function renameWaitMinutes(earlier: number[], now: number): number | null {
  const recent = earlier.filter((time) => now - time < RENAME_WINDOW_MS).sort((a, b) => a - b);
  if (recent.length < RENAMES_PER_WINDOW) return null;
  const frees = recent[recent.length - RENAMES_PER_WINDOW];
  if (frees === undefined) return null;
  return Math.max(1, Math.ceil((frees + RENAME_WINDOW_MS - now) / 60_000));
}

const snowflake = z.string().regex(/^\d{1,32}$/);
const nameSchema = z
  .string()
  .trim()
  .min(1)
  .refine((value) => [...value].length <= MAX_CHANNEL_NAME, "That name is too long");

export const channelChangesSchema = z
  .object({
    name: nameSchema.optional(),
    topic: z.string().max(MAX_TOPIC).optional(),
    slowMode: z.number().int().min(0).max(21_600).optional(),
    ageRestricted: z.boolean().optional(),
    /** Null takes the channel out of its category. */
    categoryId: snowflake.nullable().optional(),
    userLimit: z.number().int().min(0).max(MAX_USER_LIMIT).optional(),
  })
  .refine((changes) => Object.values(changes).some((value) => value !== undefined), "Nothing to change");
export type ChannelChanges = z.infer<typeof channelChangesSchema>;

export const channelUpdateSchema = z.object({
  kind: z.literal("channel_update"),
  id: snowflake,
  /** The name the channel had, for the list of requests. */
  name: z.string().max(120),
  changes: channelChangesSchema,
});
export const channelCreateSchema = z.object({
  kind: z.literal("channel_create"),
  type: z.enum(CREATABLE_TYPES),
  name: nameSchema,
  categoryId: snowflake.nullable(),
});

export interface ChannelLike {
  id: string;
  name: string;
  kind: string;
  parentId: string | null;
  position: number;
}

export interface ChannelGroup<T extends ChannelLike> {
  category: T | null;
  channels: T[];
}

/** Channels the way Discord lists them: loose ones first, then each category with its own. */
export function groupChannels<T extends ChannelLike>(channels: T[]): ChannelGroup<T>[] {
  const order = (a: T, b: T) => {
    // Discord shows voice channels below the text channels of the same category.
    const voice = (item: T) => (item.kind === "voice" || item.kind === "stage" ? 1 : 0);
    return voice(a) - voice(b) || a.position - b.position || a.id.localeCompare(b.id);
  };
  const categories = channels.filter((channel) => channel.kind === "category").sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));
  const known = new Set(categories.map((category) => category.id));
  const rest = channels.filter((channel) => channel.kind !== "category");
  const loose = rest.filter((channel) => !channel.parentId || !known.has(channel.parentId)).sort(order);
  const groups: ChannelGroup<T>[] = loose.length > 0 ? [{ category: null, channels: loose }] : [];
  for (const category of categories) {
    groups.push({ category, channels: rest.filter((channel) => channel.parentId === category.id).sort(order) });
  }
  return groups;
}

export function slowModeLabel(seconds: number): string {
  if (seconds <= 0) return "Off";
  if (seconds < 60) return `${seconds} seconds`;
  if (seconds < 3600) return `${seconds / 60} ${seconds === 60 ? "minute" : "minutes"}`;
  return `${seconds / 3600} ${seconds === 3600 ? "hour" : "hours"}`;
}
