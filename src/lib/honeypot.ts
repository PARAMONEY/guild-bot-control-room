import type { JsonObject, JsonValue } from "./settings-schema";

// The Honey Pot part of the bot's moderation settings, read for its own page.

export const HONEYPOT_ACTIONS = [
  { value: "Timeout", label: "Timeout" },
  { value: "Kick", label: "Kick from the server" },
  { value: "Ban", label: "Ban from the server" },
] as const;

/** Discord permission names the bot understands, most useful first. */
export const HONEYPOT_PERMISSIONS = [
  "ManageMessages",
  "Administrator",
  "ManageGuild",
  "ModerateMembers",
  "KickMembers",
  "BanMembers",
  "ManageChannels",
  "ManageRoles",
] as const;

/** "ManageMessages" → "Manage Messages". */
export const permissionLabel = (name: string) => (name === "ManageGuild" ? "Manage Server" : name.replace(/([a-z])([A-Z])/g, "$1 $2"));

/** The real entries of a list; the bot's files hold one empty text where nothing is set. */
export function idList(value: JsonValue | undefined): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && item.trim() !== "") : [];
}

/** The same list in the shape the bot's files use: one empty text when nothing is chosen. */
export const storedIds = (values: string[]): string[] => (values.length > 0 ? values : [""]);

export interface HoneyPot {
  enabled: boolean;
  channels: string[];
  action: string;
  timeoutTime: string;
  bypassRoles: string[];
  bypassPerms: string[];
  logChannels: string[];
  consequenceText: string;
}

export function readHoneyPot(document: JsonObject): HoneyPot {
  const found = document["HoneyPot"];
  const section: JsonObject = typeof found === "object" && found !== null && !Array.isArray(found) ? found : {};
  const text = (key: string, fallback: string) => {
    const value = section[key];
    return typeof value === "string" ? value : fallback;
  };
  return {
    enabled: section["Enabled"] === true,
    channels: idList(section["Channels"]),
    action: text("Action", "Timeout"),
    timeoutTime: text("TimeoutTime", "5m"),
    bypassRoles: idList(section["BypassRoles"]),
    bypassPerms: idList(section["BypassPerms"]),
    logChannels: idList(section["LogsChannelID"]),
    consequenceText: text("ConsequenceText", ""),
  };
}
