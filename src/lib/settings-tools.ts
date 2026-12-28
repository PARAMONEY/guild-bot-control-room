import { z } from "zod";

import { moduleDocumentSchema, moduleNameSchema, type JsonObject, type JsonValue } from "./settings-schema";

const isObject = (value: JsonValue | undefined): value is JsonObject =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** "TicketPanelSettings" -> "Ticket Panel Settings", "ChannelID" -> "Channel ID". */
export function humanize(key: string): string {
  return key
    .replace(/IDs(?![a-z])/g, "Ids")
    .replace(/[_-]+/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .replace(/\bIds\b/g, "IDs")
    .replace(/^./, (c) => c.toUpperCase())
    .trim();
}

/**
 * Where a module's main on/off switch lives in its settings, or null when the
 * module has no single switch (moderation, for example, has one per protection).
 */
export function moduleSwitchPath(module: string, document: JsonObject): string[] | null {
  if (typeof document["Enabled"] === "boolean") return ["Enabled"];
  if (typeof document["CommandsEnabled"] === "boolean") return ["CommandsEnabled"];
  const name = module.toLowerCase();
  const stem = name.replace(/s$/, "");
  const wanted = [name, stem, `${stem}settings`, `${stem}system`];
  for (const candidate of wanted) {
    for (const [key, value] of Object.entries(document)) {
      if (key.toLowerCase() === candidate && isObject(value) && typeof value["Enabled"] === "boolean") {
        return [key, "Enabled"];
      }
    }
  }
  return null;
}

export function getAt(document: JsonObject, path: string[]): JsonValue | undefined {
  let current: JsonValue | undefined = document;
  for (const key of path) {
    if (!isObject(current)) return undefined;
    current = current[key];
  }
  return current;
}

/** Returns a copy with one value changed; the path must already exist. */
export function setAt(document: JsonObject, path: string[], value: JsonValue): JsonObject {
  const [head, ...rest] = path;
  if (head === undefined) return document;
  if (rest.length === 0) return { ...document, [head]: value };
  const child = document[head];
  return isObject(child) ? { ...document, [head]: setAt(child, rest, value) } : document;
}

export function moduleEnabled(module: string, document: JsonObject): boolean | null {
  const path = moduleSwitchPath(module, document);
  const value = path ? getAt(document, path) : undefined;
  return typeof value === "boolean" ? value : null;
}

/** Which Discord picker suits a setting, judged from its name. */
export function pickerKind(label: string): "channel" | "role" | null {
  if (/\b(channel|category|categories|channels)( ids?)?$/i.test(label)) return "channel";
  if (/\broles?( ids?)?$/i.test(label)) return "role";
  return null;
}

export interface SearchEntry {
  module: string;
  moduleLabel: string;
  /** The top-level section to open. */
  section: string;
  /** Readable trail, e.g. "Ticket Settings › Support Roles". */
  trail: string;
}

/** Every setting name in a module, down to three levels, for the settings search. */
export function searchEntries(module: string, moduleLabel: string, document: JsonObject): SearchEntry[] {
  const entries: SearchEntry[] = [];
  const walk = (value: JsonObject, section: string, trail: string[], depth: number) => {
    for (const [key, child] of Object.entries(value)) {
      const next = [...trail, humanize(key)];
      const top = section || key;
      entries.push({ module, moduleLabel, section: top, trail: next.join(" › ") });
      if (depth < 3 && isObject(child)) walk(child, top, next, depth + 1);
    }
  };
  walk(document, "", [], 1);
  return entries;
}

/** A file holding everything customized, for moving a setup or keeping a copy. */
export const settingsFileSchema = z.object({
  kind: z.literal("bot-dashboard-settings"),
  version: z.literal(1),
  exportedAt: z.string().max(40),
  modules: z.record(moduleNameSchema, moduleDocumentSchema),
});
export type SettingsFile = z.infer<typeof settingsFileSchema>;

export const MAX_SETTINGS_FILE_BYTES = 5_000_000;

/** Reads an uploaded settings file; the message is shown to the person who picked it. */
export function parseSettingsFile(text: string): { ok: true; file: SettingsFile } | { ok: false; message: string } {
  if (text.length > MAX_SETTINGS_FILE_BYTES) return { ok: false, message: "That file is too large (5 MB at most)." };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, message: "That file isn't a settings file from this dashboard." };
  }
  const parsed = settingsFileSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, message: "That file isn't a settings file from this dashboard." };
  if (Object.keys(parsed.data.modules).length === 0) return { ok: false, message: "That file has no settings in it." };
  return { ok: true, file: parsed.data };
}

/** Moves one item of a list to another place; out-of-range moves leave the list as it was. */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  if (item === undefined) return list;
  next.splice(to, 0, item);
  return next;
}
