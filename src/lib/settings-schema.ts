import { z } from "zod";

// What the dashboard owner can change about the bot. Shared by the pages, the
// server functions and the endpoints the bot add-on calls.

export const STATUSES = ["online", "idle", "dnd", "invisible"] as const;
export const ACTIVITY_TYPES = ["playing", "watching", "listening", "competing", "custom"] as const;

const emptyToNull = (value: string | null) => (value && value.trim() ? value.trim() : null);

export const brandingSchema = z.object({
  // Discord's own limits: names are 2-32 characters, activity text up to 128.
  username: z
    .string()
    .max(32)
    .nullable()
    .default(null)
    .transform(emptyToNull)
    .refine((v) => v === null || v.length >= 2, "The name needs at least 2 characters"),
  description: z.string().max(400).nullable().default(null).transform(emptyToNull),
  status: z.enum(STATUSES).nullable().default(null),
  activityType: z.enum(ACTIVITY_TYPES).nullable().default(null),
  activityText: z.string().max(128).nullable().default(null).transform(emptyToNull),
  brandColor: z
    .string()
    .nullable()
    .default(null)
    .transform(emptyToNull)
    .refine((v) => v === null || /^#[0-9a-fA-F]{6}$/.test(v), "Use a colour like #1769FF"),
});
export type Branding = z.infer<typeof brandingSchema>;
export const EMPTY_BRANDING: Branding = brandingSchema.parse({});

export const nicknameSchema = z.string().max(32).nullable().transform(emptyToNull);

export const IMAGE_KINDS = ["avatar", "banner"] as const;
export type ImageKind = (typeof IMAGE_KINDS)[number];
/** Pictures are shrunk in the browser first; this is the ceiling for what is stored. */
export const MAX_IMAGE_CHARS = 1_500_000;
export const imageDataUrlSchema = z
  .string()
  .max(MAX_IMAGE_CHARS, "That picture is too large")
  .regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/, "Unsupported picture");

export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };
export type JsonObject = { [key: string]: JsonValue };

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const MAX_DOCUMENT_CHARS = 600_000;
const MAX_DEPTH = 40;

function isSafeJson(value: unknown, depth: number): value is JsonValue {
  if (depth > MAX_DEPTH) return false;
  if (value === null || typeof value === "string" || typeof value === "boolean") return true;
  if (typeof value === "number") return Number.isFinite(value);
  if (Array.isArray(value)) return value.every((item) => isSafeJson(item, depth + 1));
  if (typeof value !== "object") return false;
  return Object.entries(value).every(
    ([key, item]) => !FORBIDDEN_KEYS.has(key) && key.length <= 100 && isSafeJson(item, depth + 1),
  );
}

/** A module's settings: a plain tree of text, numbers, switches and lists. */
export const moduleDocumentSchema = z.custom<JsonObject>(
  (value) =>
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    isSafeJson(value, 0) &&
    JSON.stringify(value).length <= MAX_DOCUMENT_CHARS,
  "These settings are not in a shape the bot understands",
);

export const moduleNameSchema = z.string().regex(/^[A-Za-z][A-Za-z0-9]{0,39}$/);
export const commandNameSchema = z.string().regex(/^[\p{L}\p{N}_-]{1,32}$/u);

export const applyReportSchema = z.object({
  key: z.string().regex(/^(branding|commands|module:[A-Za-z][A-Za-z0-9]{0,39})$/),
  ok: z.boolean(),
  issues: z.array(z.string().max(500)).max(20).default([]),
});

/** The bot's answer to something the dashboard asked it to post. */
export const actionResultSchema = z.object({
  id: z.string().uuid(),
  ok: z.boolean(),
  message: z.string().max(500).default(""),
});

export const settingsPollSchema = z.object({
  revision: z.number().int().nullable().default(null),
  reports: z.array(applyReportSchema).max(60).default([]),
  /** True when this add-on version can post panels and wants the waiting requests. */
  actions: z.boolean().default(false),
  actionResults: z.array(actionResultSchema).max(20).default([]),
});

export const moduleDefaultSchema = z.object({
  module: moduleNameSchema,
  label: z.string().max(100).default(""),
  document: moduleDocumentSchema,
});

export interface ApplyReport {
  ok: boolean;
  issues: string[];
  reportedAt: string;
}

/**
 * Where a saved change stands: the bot's answer counts only when it came after the change.
 */
export function applyState(
  changedAt: string | null,
  report: ApplyReport | null,
): "none" | "waiting" | "applied" | "rejected" {
  if (!changedAt) return "none";
  if (!report || Date.parse(report.reportedAt) < Date.parse(changedAt)) return "waiting";
  return report.ok ? "applied" : "rejected";
}

/** Sets or removes one command in the list of switched-off commands. */
export function toggleCommand(disabled: string[], name: string, enabled: boolean): string[] {
  const rest = disabled.filter((item) => item !== name);
  return enabled ? rest : [...rest, name].sort();
}
