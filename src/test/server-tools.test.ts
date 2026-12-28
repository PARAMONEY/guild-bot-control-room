import { describe, expect, it } from "vitest";

import { emojiNameFrom, emojiNameSchema, emojiSlots, galleryPayloadSchema, toolRequestSchema } from "@/lib/server-tools";
import { moveItem } from "@/lib/settings-tools";

const PNG = "data:image/png;base64,iVBORw0KGgo=";

describe("emoji names", () => {
  it("accepts 2 to 32 letters, digits or underscores and nothing else", () => {
    expect(emojiNameSchema.safeParse("party_cat2").success).toBe(true);
    expect(emojiNameSchema.safeParse("a").success).toBe(false);
    expect(emojiNameSchema.safeParse("party cat").success).toBe(false);
    expect(emojiNameSchema.safeParse("x".repeat(33)).success).toBe(false);
  });

  it("derives a usable name from a file name", () => {
    expect(emojiNameFrom("Party Cat (1).png")).toBe("Party_Cat_1");
    expect(emojiNameFrom("😀.gif")).toBe("emoji");
    expect(emojiNameSchema.safeParse(emojiNameFrom(`${"long name ".repeat(10)}.webp`)).success).toBe(true);
  });
});

describe("emoji places", () => {
  it("follows Discord's boost levels", () => {
    expect([0, 1, 2, 3].map(emojiSlots)).toEqual([50, 100, 150, 250]);
  });
});

describe("requests to the bot", () => {
  it("needs a valid name and a picture to add an emoji", () => {
    expect(toolRequestSchema.safeParse({ kind: "emoji_add", name: "wave", image: PNG }).success).toBe(true);
    expect(toolRequestSchema.safeParse({ kind: "emoji_add", name: "no spaces", image: PNG }).success).toBe(false);
    expect(toolRequestSchema.safeParse({ kind: "emoji_add", name: "wave", image: "https://example.com/a.png" }).success).toBe(false);
  });

  it("refuses an emoji picture over Discord's 256 KB", () => {
    const big = `data:image/png;base64,${"A".repeat(360_000)}`;
    expect(toolRequestSchema.safeParse({ kind: "emoji_add", name: "wave", image: big }).success).toBe(false);
  });

  it("needs a label to block a picture and an id to unblock one", () => {
    expect(toolRequestSchema.safeParse({ kind: "image_block", name: "  ", image: PNG }).success).toBe(false);
    expect(toolRequestSchema.safeParse({ kind: "image_block", name: "Fake giveaway", image: PNG }).success).toBe(true);
    expect(toolRequestSchema.safeParse({ kind: "image_unblock", id: "", name: "x" }).success).toBe(false);
  });

  it("rejects kinds it does not know", () => {
    expect(toolRequestSchema.safeParse({ kind: "ban_everyone", id: "1", name: "x" }).success).toBe(false);
  });
});

describe("blocked pictures from the bot", () => {
  it("keeps a JPEG preview and refuses anything that is not a picture", () => {
    const base = { guildId: "900000000000000004", total: 1, custom: 1, limit: 500, maxImageSizeMB: 25 };
    const ok = galleryPayloadSchema.safeParse({ ...base, entries: [{ id: "abc", name: "Scam", preview: "data:image/jpeg;base64,/9j/4AAQ" }] });
    expect(ok.success).toBe(true);
    const bad = galleryPayloadSchema.safeParse({ ...base, entries: [{ id: "abc", name: "Scam", preview: "javascript:alert(1)" }] });
    expect(bad.success).toBe(false);
  });
});

describe("reordering message parts", () => {
  it("moves a part up or down and leaves impossible moves alone", () => {
    expect(moveItem(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"]);
    expect(moveItem(["a", "b", "c"], 0, 1)).toEqual(["b", "a", "c"]);
    const list = ["a", "b"];
    expect(moveItem(list, 0, -1)).toBe(list);
    expect(moveItem(list, 1, 2)).toBe(list);
  });
});
