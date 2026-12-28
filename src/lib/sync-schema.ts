import { z } from "zod";

import { activityStateSchema } from "./bot-activity";
import { emojiSchema } from "./server-tools";
import { moduleDefaultSchema } from "./settings-schema";

// Shape of what the bot add-on sends, and of what the dashboard reads back.
const text = (max: number) => z.string().max(max).default("");
const optionalText = (max: number) => z.string().max(max).nullable().default(null);
const count = z.number().default(0);
const when = z.string().max(40).nullable().default(null);

export const botSchema = z.object({
  id: text(32),
  username: text(100),
  avatarUrl: optionalText(500),
  guildCount: count,
  commandCount: count,
  ping: count,
  startedAt: when,
  /** False when another dashboard add-on already owns the bot's settings. */
  control: z.boolean().default(true),
});

export const commandSchema = z.object({
  name: z.string().min(1).max(100),
  description: text(300),
  subcommands: z.array(z.string().max(100)).max(50).default([]),
  /** Commands the bot never lets anyone switch off. */
  locked: z.boolean().default(false),
});

export const leaderboardEntrySchema = z.object({
  userId: z.string().max(32),
  username: text(100),
  avatarUrl: optionalText(500),
  level: count,
  totalXp: count,
  messages: count,
  voiceSeconds: count,
});

export const caseSchema = z.object({
  caseNumber: count,
  action: text(40),
  targetId: text(32),
  targetTag: text(256),
  actorId: text(32),
  actorTag: text(256),
  reason: text(1000),
  createdAt: when,
  expiresAt: when,
});

export const ticketSchema = z.object({
  ticketNumber: count,
  userId: text(32),
  username: text(100),
  type: text(100),
  status: text(40),
  priority: text(40),
  claimedBy: optionalText(100),
  createdAt: when,
  closedAt: when,
});

export const giveawaySchema = z.object({
  id: text(64),
  prize: text(300),
  status: text(40),
  winnerCount: count,
  entrants: count,
  endsAt: when,
});

export const suggestionSchema = z.object({
  id: text(64),
  text: text(2000),
  authorName: text(100),
  status: text(40),
  upvotes: count,
  downvotes: count,
  createdAt: when,
});

export const guildInfoSchema = z.object({
  id: z.string().min(1).max(32),
  name: text(200),
  iconUrl: optionalText(500),
  memberCount: count,
  boostCount: count,
  boostTier: count,
  channelCount: count,
  roleCount: count,
  emojiCount: count,
  totalMessages: count,
});

export const channelSchema = z.object({
  id: z.string().min(1).max(32),
  name: text(120),
  /** "text", "voice", "category", "announcement", "forum", "stage" or "thread". */
  kind: text(20),
  /** The category it sits in. */
  parentId: optionalText(32),
  position: count,
  topic: text(1024),
  /** Seconds members wait between messages. */
  slowMode: count,
  ageRestricted: z.boolean().default(false),
  userLimit: count,
  /** False when the bot's role is not allowed to change this channel. */
  editable: z.boolean().default(true),
});

export const roleSchema = z.object({
  id: z.string().min(1).max(32),
  name: text(120),
  color: optionalText(9),
});

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const dailyActivitySchema = z.object({
  day,
  messages: count,
  /** Member count at the end of that day; null when the bot was not running. */
  members: z.number().nullable().default(null),
  joins: count,
  leaves: count,
});

const outcomeSchema = z.object({ retained: count, left: count, unknown: count });
const NO_OUTCOME = { retained: 0, left: 0, unknown: 0 };

export const analyticsSchema = z.object({
  daily: z.array(dailyActivitySchema).max(400).default([]),
  /** What happened to members who joined: still here after 7 and 30 days, or gone. */
  retention: z
    .object({ joins: count, day7: outcomeSchema.default(NO_OUTCOME), day30: outcomeSchema.default(NO_OUTCOME) })
    .default({ joins: 0, day7: NO_OUTCOME, day30: NO_OUTCOME }),
});
export const EMPTY_ANALYTICS = analyticsSchema.parse({});

export const guildPayloadSchema = guildInfoSchema.extend({
  analytics: analyticsSchema.default(EMPTY_ANALYTICS),
  channels: z.array(channelSchema).max(500).default([]),
  roles: z.array(roleSchema).max(250).default([]),
  emojis: z.array(emojiSchema).max(600).default([]),
  leaderboard: z.array(leaderboardEntrySchema).max(100).default([]),
  cases: z.array(caseSchema).max(100).default([]),
  tickets: z.array(ticketSchema).max(100).default([]),
  giveaways: z.array(giveawaySchema).max(50).default([]),
  suggestions: z.array(suggestionSchema).max(100).default([]),
});

export const eventSchema = z.object({
  key: z.string().min(1).max(64),
  guildId: z.string().min(1).max(32),
  userId: z.string().min(1).max(32),
  username: text(100),
  avatarUrl: optionalText(500),
  command: z.string().min(1).max(200),
  occurredAt: z
    .string()
    .max(40)
    .refine((v) => !Number.isNaN(Date.parse(v)), "must be a date"),
});

export const syncPayloadSchema = z.object({
  bot: botSchema,
  commands: z.array(commandSchema).max(500).default([]),
  guilds: z.array(guildPayloadSchema).max(50),
  events: z.array(eventSchema).max(500).default([]),
  /** The bot's own module settings files, sent when they change. */
  defaults: z.array(moduleDefaultSchema).max(60).nullable().default(null),
  /** The bot's rotating activities; absent from add-on versions that cannot manage them. */
  activity: activityStateSchema.nullable().default(null),
});

export type BotInfo = z.infer<typeof botSchema>;
export type CommandInfo = z.infer<typeof commandSchema>;
export type LeaderboardEntry = z.infer<typeof leaderboardEntrySchema>;
export type ModerationCase = z.infer<typeof caseSchema>;
export type Ticket = z.infer<typeof ticketSchema>;
export type Giveaway = z.infer<typeof giveawaySchema>;
export type Suggestion = z.infer<typeof suggestionSchema>;
export type GuildInfo = z.infer<typeof guildInfoSchema>;
export type ChannelInfo = z.infer<typeof channelSchema>;
export type RoleInfo = z.infer<typeof roleSchema>;
export type DailyActivity = z.infer<typeof dailyActivitySchema>;
export type Analytics = z.infer<typeof analyticsSchema>;
export type SyncPayload = z.infer<typeof syncPayloadSchema>;

/** Reads a stored value back, falling back instead of throwing on old or odd data. */
export function readStored<T>(schema: z.ZodType<T>, value: unknown, fallback: T): T {
  const parsed = schema.safeParse(value);
  return parsed.success ? parsed.data : fallback;
}
