import { z } from "zod";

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

export const guildPayloadSchema = guildInfoSchema.extend({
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
});

export type BotInfo = z.infer<typeof botSchema>;
export type CommandInfo = z.infer<typeof commandSchema>;
export type LeaderboardEntry = z.infer<typeof leaderboardEntrySchema>;
export type ModerationCase = z.infer<typeof caseSchema>;
export type Ticket = z.infer<typeof ticketSchema>;
export type Giveaway = z.infer<typeof giveawaySchema>;
export type Suggestion = z.infer<typeof suggestionSchema>;
export type GuildInfo = z.infer<typeof guildInfoSchema>;
export type SyncPayload = z.infer<typeof syncPayloadSchema>;

/** Reads a stored value back, falling back instead of throwing on old or odd data. */
export function readStored<T>(schema: z.ZodType<T>, value: unknown, fallback: T): T {
  const parsed = schema.safeParse(value);
  return parsed.success ? parsed.data : fallback;
}
