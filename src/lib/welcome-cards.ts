import { z } from "zod";

import { getAt, setAt } from "./settings-tools";
import type { JsonObject, JsonValue } from "./settings-schema";

// Welcome and leave cards: the picture your bot can draw instead of a message.
// The shapes, starting designs and limits below are the bot's own; the bot is
// still the one that accepts or refuses a design.

export const CARD_MODULE = "welcomeLeave";

export const CARD_TARGETS = [
  { key: "welcome", kind: "welcome", path: ["WelcomeMessage"], label: "Welcome message", section: "WelcomeMessage", hasChannel: true },
  { key: "welcomeDm", kind: "welcome", path: ["WelcomeMessage", "DM"], label: "Welcome DM", section: "WelcomeMessage", hasChannel: false },
  { key: "leave", kind: "leave", path: ["LeaveMessage"], label: "Leave message", section: "LeaveMessage", hasChannel: true },
] as const;
export type CardTarget = (typeof CARD_TARGETS)[number];
export type CardTargetKey = CardTarget["key"];
export const cardTarget = (key: string): CardTarget => CARD_TARGETS.find((target) => target.key === key) ?? CARD_TARGETS[0];

export const CARD_FONTS = [
  { id: "sans", name: "Plus Jakarta Sans" },
  { id: "lato", name: "Lato" },
  { id: "lilita", name: "Lilita One" },
  { id: "bubblegum", name: "Bubblegum Sans" },
  { id: "pacifico", name: "Pacifico" },
  { id: "serif", name: "Classic serif" },
  { id: "mono", name: "Monospace" },
] as const;

/** Whole-number settings and the smallest and largest value the bot accepts. */
export const CARD_RANGES = {
  Width: [600, 1600],
  Height: [320, 800],
  OverlayOpacity: [0, 100],
  BorderRadius: [0, 80],
  Padding: [20, 80],
  AvatarSize: [64, 600],
  AvatarBorderWidth: [0, 24],
  TitleSize: [20, 180],
  SubtitleSize: [14, 120],
  FooterSize: [12, 100],
  BackgroundX: [0, 100],
  BackgroundY: [0, 100],
  AvatarShadowBlur: [0, 40],
  TimeSize: [12, 100],
} as const satisfies Record<string, readonly [number, number]>;
export type CardNumber = keyof typeof CARD_RANGES;

/** Longest text the bot accepts per line of the card. */
export const CARD_TEXT_LIMITS = { Title: 200, Subtitle: 300, Footer: 200, Time: 200, Content: 1000 } as const;
export type CardText = keyof typeof CARD_TEXT_LIMITS;

/** Words the bot fills in on the card itself. */
export const CARD_VARIABLES = [
  "displayName", "userName", "userTag", "userId", "guildName", "guildId",
  "memberCount", "memberCountNumeric", "invitedBy", "invitedByCount", "time", "date", "dateTime",
] as const;

const BLANK_STYLE: JsonObject = {
  Width: 1080, Height: 440, Layout: "left", Font: "sans", BackgroundColor: "#FFFFFF", GradientColor: "#F0F3F7",
  AccentColor: "#FFFFFF", TextColor: "#17212E", SubtitleColor: "#626E7D", BorderRadius: 18, Padding: 48,
  AvatarEnabled: false, AvatarSize: 180, AvatarShape: "circle", AvatarBorderWidth: 0, TitleSize: 80, SubtitleSize: 32, FooterSize: 22,
};

export interface CardPreset {
  id: string;
  name: string;
  description: string;
  /** Presets with drawn scenery; their text starts as "Welcome" / "Goodbye". */
  illustrated: boolean;
  /** Two colours that hint at the look in the gallery. */
  swatch: [string, string];
  style: JsonObject;
  footer?: { welcome: string; leave: string };
}

const ILLUSTRATED_FOOTER = { welcome: "{guildName} · {memberCountNumeric} members", leave: "Thanks for being part of {guildName}" };

/** The designs your bot offers to start from. */
export const CARD_PRESETS: CardPreset[] = [
  {
    id: "blank", name: "Blank canvas", description: "Start with your own background, text and avatar.",
    illustrated: false, swatch: ["#FFFFFF", "#F0F3F7"], style: BLANK_STYLE,
  },
  {
    id: "meadow", name: "Meadow", description: "Open skies, rolling hills and rounded welcome lettering.",
    illustrated: true, swatch: ["#DDF3F0", "#A8D28E"], footer: ILLUSTRATED_FOOTER,
    style: {
      Width: 1080, Height: 440, Layout: "left", Font: "sans", BackgroundColor: "#DDF3F0", GradientColor: "#A8D28E",
      AccentColor: "#FFFFFF", TextColor: "#FFFFFF", SubtitleColor: "#244D3B", BorderRadius: 20, Padding: 48,
      AvatarEnabled: true, AvatarSize: 196, AvatarShape: "circle", AvatarBorderWidth: 6, AvatarBorderColor: "#FFFFFF", AvatarShadowBlur: 6,
      TitleSize: 112, SubtitleSize: 44, FooterSize: 26, TimeSize: 22,
      TextStyles: {
        Title: { Font: "lilita", OutlineColor: "#285141", OutlineWidth: 2, ShadowColor: "#2B554B", ShadowBlur: 4 },
        Subtitle: { Font: "sans", Color: "#214533" }, Footer: { Font: "sans", Color: "#34543C" }, Time: { Font: "sans", Color: "#34543C" },
      },
    },
  },
  {
    id: "pastel", name: "Pastel paper", description: "Pink gingham, layered paper and flowing script.",
    illustrated: true, swatch: ["#F5DCE5", "#ACE0E3"], footer: ILLUSTRATED_FOOTER,
    style: {
      Width: 1080, Height: 440, Layout: "right", Font: "lato", BackgroundColor: "#F5DCE5", GradientColor: "#FFF9FB",
      AccentColor: "#ACE0E3", TextColor: "#B96C88", SubtitleColor: "#6C5364", BorderRadius: 20, Padding: 48,
      AvatarEnabled: true, AvatarSize: 196, AvatarShape: "circle", AvatarBorderWidth: 8, AvatarBorderColor: "#FFFFFF", AvatarShadowBlur: 6,
      TitleSize: 108, SubtitleSize: 42, FooterSize: 26, TimeSize: 22,
      TextStyles: {
        Title: { Font: "pacifico", OutlineColor: "#FFF9FB", OutlineWidth: 3, ShadowColor: "#A68098", ShadowBlur: 2 },
        Subtitle: { Font: "lato", Color: "#614659" }, Footer: { Font: "lato", Color: "#755C6B" }, Time: { Font: "lato", Color: "#755C6B" },
      },
    },
  },
  {
    id: "cookie", name: "Cookie club", description: "Chunky icing lettering and illustrated cookie corners.",
    illustrated: true, swatch: ["#FBEEDB", "#C48A59"], footer: ILLUSTRATED_FOOTER,
    style: {
      Width: 1080, Height: 440, Layout: "center", Font: "bubblegum", BackgroundColor: "#FBEEDB", GradientColor: "#F0D4AF",
      AccentColor: "#C48A59", TextColor: "#B87449", SubtitleColor: "#795135", BorderRadius: 20, Padding: 48,
      AvatarEnabled: false, AvatarSize: 170, AvatarShape: "circle", AvatarBorderWidth: 6, AvatarBorderColor: "#FFFFFF", AvatarShadowBlur: 0,
      TitleSize: 138, SubtitleSize: 40, FooterSize: 25, TimeSize: 22,
      TextStyles: {
        Title: { Font: "lilita", OutlineColor: "#FFFFFF", OutlineWidth: 8, ShadowColor: "#A37C5C", ShadowBlur: 2 },
        Subtitle: { Font: "sans", Color: "#71492F" }, Footer: { Font: "sans", Color: "#795A42" }, Time: { Font: "sans", Color: "#795A42" },
      },
    },
  },
];

/** A card with every setting the bot expects, switched off and empty. */
export function cardDefaults(): JsonObject {
  return {
    Enabled: false, Preset: "blank", ...structuredClone(BLANK_STYLE), Positions: {}, TextStyles: {}, BackgroundImage: "", OverlayOpacity: 0,
    BackgroundFit: "cover", BackgroundX: 50, BackgroundY: 50, AvatarBorderColor: "", AvatarShadowBlur: 0, AvatarShadowColor: "#000000",
    Title: "", Subtitle: "", Footer: "", Time: "", TimeSize: 20, Content: "",
  };
}

/** A fresh card in one of the bot's designs, with its starting words for a welcome or a goodbye. */
export function cardFromPreset(kind: "welcome" | "leave", presetId: string, enabled: boolean): JsonObject {
  const preset = CARD_PRESETS.find((item) => item.id === presetId) ?? CARD_PRESETS[0];
  const card = { ...cardDefaults(), ...(preset ? structuredClone(preset.style) : {}), Preset: preset?.id ?? "blank", Enabled: enabled };
  if (!preset || preset.id === "blank") return card;
  const leave = kind === "leave";
  return {
    ...card,
    Title: preset.illustrated ? (leave ? "Goodbye" : "Welcome") : "{displayName}",
    Subtitle: preset.illustrated ? "{displayName}" : leave ? "Thanks for being part of {guildName}" : "Welcome to {guildName}",
    Footer: preset.footer ? preset.footer[kind] : leave ? "{memberCountNumeric} members" : "Member {memberCountNumeric}",
    Content: leave ? "" : "{userMention}",
  };
}

const isObject = (value: JsonValue | undefined): value is JsonObject =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** The card saved for one message, completed with the bot's defaults; a fresh one when none is saved. */
export function readCard(document: JsonObject, target: CardTarget): JsonObject {
  const saved = getAt(document, [...target.path, "Canvas"]);
  return isObject(saved) ? { ...cardDefaults(), ...saved } : cardDefaults();
}

/** True when the document already carries a card for this message. */
export function hasCard(document: JsonObject, target: CardTarget): boolean {
  return isObject(getAt(document, [...target.path, "Canvas"]));
}

export function writeCard(document: JsonObject, target: CardTarget, card: JsonObject): JsonObject {
  return setAt(document, [...target.path, "Canvas"], card);
}

/** Keeps a typed number inside what the bot accepts, as a whole number. */
export function clampCardNumber(key: CardNumber, value: number): number {
  const [min, max] = CARD_RANGES[key];
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

export const cardNumber = (card: JsonObject, key: CardNumber): number => {
  const value = card[key];
  return typeof value === "number" ? value : CARD_RANGES[key][0];
};
export const cardString = (card: JsonObject, key: string): string => {
  const value = card[key];
  return typeof value === "string" ? value : "";
};

/** What the dashboard sends when it asks the bot to draw a card. */
export const cardPreviewRequestSchema = z.object({
  target: z.enum(["welcome", "welcomeDm", "leave"]),
  design: z.custom<JsonObject>(
    (value) => typeof value === "object" && value !== null && !Array.isArray(value) && JSON.stringify(value).length <= 20_000,
    "That design is too large",
  ),
});

/** The picture the bot sends back. */
export const cardPreviewPayloadSchema = z.object({
  id: z.string().uuid(),
  image: z.string().max(2_800_000).regex(/^data:image\/png;base64,[A-Za-z0-9+/=]+$/),
  warnings: z.array(z.string().max(300)).max(10).default([]),
});

type TextPart = "Title" | "Subtitle" | "Footer" | "Time";
const OTHER_TEXT: TextPart[] = ["Subtitle", "Footer", "Time"];

function textStyles(card: JsonObject): JsonObject {
  const styles = card["TextStyles"];
  return isObject(styles) ? styles : {};
}

function withStyle(card: JsonObject, parts: TextPart[], key: "Font" | "Color", value: string, always: boolean): JsonObject {
  const styles = { ...textStyles(card) };
  for (const part of parts) {
    const current = styles[part];
    const style = isObject(current) ? current : {};
    // Designs that set a look per line keep doing so; others stay on the card-wide setting.
    if (always || key in style) styles[part] = { ...style, [key]: value };
  }
  return { ...card, TextStyles: styles };
}

/** The font the big first line is drawn in. */
export function titleFont(card: JsonObject): string {
  const style = textStyles(card)["Title"];
  const own = isObject(style) ? style["Font"] : undefined;
  return typeof own === "string" ? own : cardString(card, "Font");
}

/** Changes the font of the first line only. */
export const setTitleFont = (card: JsonObject, font: string): JsonObject => withStyle(card, ["Title"], "Font", font, true);

/** Changes the font of every other line, also where the design had its own font for a line. */
export const setTextFont = (card: JsonObject, font: string): JsonObject => withStyle({ ...card, Font: font }, OTHER_TEXT, "Font", font, false);

export const setTitleColor = (card: JsonObject, color: string): JsonObject =>
  withStyle({ ...card, TextColor: color }, ["Title"], "Color", color, false);

export const setTextColor = (card: JsonObject, color: string): JsonObject =>
  withStyle({ ...card, SubtitleColor: color }, OTHER_TEXT, "Color", color, false);
