import type { JsonObject } from "./settings-schema";

// The building blocks of a message design, in the shapes the bot's files use.

/** A picture that loads, so a new part is valid until its real address is filled in. */
const SAMPLE_PICTURE = "https://i.imgur.com/LbjDuZ8.png";

export const PART_KINDS = ["text_display", "separator", "media_gallery", "section", "container"] as const;
export type PartKind = (typeof PART_KINDS)[number];

export const PART_LABELS: Record<PartKind, string> = {
  text_display: "Text",
  separator: "Divider line",
  media_gallery: "Pictures",
  section: "Text with a small picture",
  container: "Box with a colour stripe",
};

export const isPartKind = (value: string): value is PartKind => (PART_KINDS as readonly string[]).includes(value);

/** A new, valid part. `text` carries over what was already written when a part changes kind. */
export function newPart(kind: PartKind, text = ""): JsonObject {
  const content = text || "Your text here";
  switch (kind) {
    case "text_display":
      return { Type: kind, Content: content };
    case "separator":
      return { Type: kind, Divider: true, Spacing: "small" };
    case "media_gallery":
      return { Type: kind, Items: [{ Media: { URL: SAMPLE_PICTURE } }] };
    case "section":
      return { Type: kind, Text: { Content: content }, Accessory: { Type: "thumbnail", Media: { URL: SAMPLE_PICTURE } } };
    case "container":
      return { Type: kind, AccentColor: "#5865F2", Components: [{ Type: "text_display", Content: content }] };
  }
}

/** The text a part shows, wherever its kind keeps it. */
export function partText(part: JsonObject): string {
  if (typeof part["Content"] === "string") return part["Content"];
  const text = part["Text"];
  if (typeof text === "object" && text !== null && !Array.isArray(text) && typeof text["Content"] === "string") return text["Content"];
  return "";
}

/** True for a list whose items are message parts. */
export function isPartList(label: string, items: unknown[]): boolean {
  return label === "Components" && items.every((item) => typeof item === "object" && item !== null && "Type" in item);
}

/** Boxes cannot sit inside other boxes or next to buttons; everything else goes anywhere. */
export function partChoices(siblings: JsonObject[]): PartKind[] {
  const topLevel = siblings.some((part) => String(part["Type"]).toLowerCase() === "container");
  return PART_KINDS.filter((kind) => kind !== "container" || topLevel);
}
