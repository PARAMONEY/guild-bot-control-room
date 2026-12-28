import type { JsonObject, JsonValue } from "./settings-schema";

// Messages the bot posts on request: ticket panels, the verification panel and the
// Honey Pot warning. The previews mirror how the bot itself assembles them.

const isObject = (value: JsonValue | undefined): value is JsonObject =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: JsonValue | undefined) => (typeof value === "string" ? value : "");
const objects = (value: JsonValue | undefined) => (Array.isArray(value) ? value.filter(isObject) : []);
const strings = (value: JsonValue | undefined) =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && item.trim() !== "") : [];
const child = (value: JsonObject, key: string): JsonObject => {
  const found = value[key];
  return isObject(found) ? found : {};
};

export const ACTION_KINDS = ["ticket_panel", "verification_panel", "honeypot_warning"] as const;
export type ActionKind = (typeof ACTION_KINDS)[number];

/** How long the bot has to pick a request up before it counts as unanswered. */
export const ACTION_TIMEOUT_MS = 3 * 60_000;

export type ActionState = "waiting" | "done" | "failed" | "unanswered";

export function actionState(status: string, createdAt: string, now: number): ActionState {
  if (status === "done") return "done";
  if (status === "failed") return "failed";
  return now - Date.parse(createdAt) > ACTION_TIMEOUT_MS ? "unanswered" : "waiting";
}

export interface TicketType {
  key: string;
  name: string;
  panel: string;
  label: string;
  emoji: string;
  style: string;
  description: string;
}

/** Enabled ticket types, in the order the bot shows them. */
export function ticketTypes(document: JsonObject): TicketType[] {
  const types: TicketType[] = [];
  for (const [key, value] of Object.entries(child(document, "TicketTypes"))) {
    if (!isObject(value) || value["Enabled"] === false) continue;
    const button = child(value, "Button");
    types.push({
      key,
      name: text(value["Name"]) || key,
      panel: text(value["Panel"]),
      label: text(button["Label"]),
      emoji: text(button["Emoji"]),
      style: text(button["Style"]) || "Primary",
      description: text(button["Description"]),
    });
  }
  const order = strings(child(document, "TicketSettings")["TypeOrder"]);
  if (order.length === 0) return types;
  const rank = (key: string) => (order.includes(key) ? order.indexOf(key) : order.length);
  return types
    .map((type, index) => ({ type, index }))
    .sort((a, b) => rank(a.type.key) - rank(b.type.key) || a.index - b.index)
    .map((entry) => entry.type);
}

const buttonPart = (type: TicketType): JsonObject => ({
  Type: "button",
  Label: type.label,
  Emoji: type.emoji,
  Style: type.style,
});

const selectPart = (types: TicketType[], placeholder: string): JsonObject => ({
  Type: "string_select",
  Placeholder: placeholder,
  Options: types.map((type) => ({ Label: type.label || type.name, Description: type.description, Emoji: type.emoji })),
});

const row = (parts: JsonObject[]): JsonObject => ({ Type: "action_row", Components: parts });

export const ticketPanelNames = (document: JsonObject): string[] =>
  Object.entries(child(document, "TicketPanelSettings"))
    .filter(([, value]) => isObject(value))
    .map(([name]) => name);

/**
 * The panel as members see it: its design plus the buttons or dropdown for the
 * ticket types linked to it. A line holding only {button_Type1,Type2} or
 * {selectmenu_Type1} places those controls inside the design.
 */
export function ticketPanelPreview(document: JsonObject, panelName: string): JsonObject {
  const panel = child(child(document, "TicketPanelSettings"), panelName);
  const placeholder = text(panel["SelectMenuPlaceholder"]) || "Select a ticket type";
  const types = ticketTypes(document).filter((type) => type.panel === panelName);
  const byKey = new Map(types.map((type) => [type.key, type]));
  let inline = false;

  const expand = (part: JsonObject): JsonObject => {
    if (text(part["Type"]).toLowerCase() === "text_display") {
      const match = text(part["Content"]).trim().match(/^\{(button|selectmenu)_([A-Za-z0-9_,-]+)\}$/i);
      if (match) {
        inline = true;
        const chosen = (match[2] ?? "").split(",").flatMap((key) => byKey.get(key) ?? []);
        return (match[1] ?? "").toLowerCase() === "selectmenu"
          ? row([selectPart(chosen, placeholder)])
          : row(chosen.map(buttonPart));
      }
    }
    return Array.isArray(part["Components"]) ? { ...part, Components: objects(part["Components"]).map(expand) } : part;
  };

  const components = objects(panel["Components"]).map(expand);
  if (!inline && types.length > 0) {
    if (child(document, "TicketSettings")["UseSelectMenu"] !== false) components.push(row([selectPart(types, placeholder)]));
    else for (let index = 0; index < types.length; index += 5) components.push(row(types.slice(index, index + 5).map(buttonPart)));
  }
  return { Components: components };
}

/** The verification panel with its button, placed inside the last container like the bot does. */
export function verificationPreview(document: JsonObject): JsonObject {
  const button = child(document, "Button");
  const control = row([
    { Type: "button", Label: text(button["Label"]) || "Verify", Emoji: text(button["Emoji"]), Style: text(button["Style"]) || "Success" },
  ]);
  const components = objects(child(document, "Panel")["Components"]);
  const last = components.map((part) => text(part["Type"]).toLowerCase()).lastIndexOf("container");
  if (last === -1) return { Components: [...components, control] };
  return {
    Components: components.map((part, index) =>
      index === last ? { ...part, Components: [...objects(part["Components"]), control] } : part,
    ),
  };
}

export interface HoneyPotInfo {
  enabled: boolean;
  channelIds: string[];
  /** Null when the bot's own standard warning is used. */
  preview: JsonObject | null;
}

export function honeyPotInfo(document: JsonObject): HoneyPotInfo {
  const rule = child(document, "HoneyPot");
  const warning = child(rule, "Warning");
  return {
    enabled: rule["Enabled"] === true,
    channelIds: strings(rule["Channels"]).filter((id) => /^\d{15,22}$/.test(id)),
    preview: objects(warning["Components"]).length > 0 ? { Components: objects(warning["Components"]) } : null,
  };
}

export const ticketsEnabled = (document: JsonObject) => child(document, "TicketSettings")["Enabled"] !== false;
export const verificationEnabled = (document: JsonObject) => child(document, "Verification")["Enabled"] === true;
export const verificationChannels = (document: JsonObject) =>
  strings(child(document, "Verification")["ChannelID"]).filter((id) => /^\d{15,22}$/.test(id));

/** Channels a panel can be posted in. */
export const isPostableChannel = (kind: string) => kind === "text" || kind === "announcement";
