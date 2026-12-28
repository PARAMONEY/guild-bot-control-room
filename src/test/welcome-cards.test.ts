import { describe, expect, it } from "vitest";

import {
  CARD_PRESETS,
  CARD_RANGES,
  CARD_TARGETS,
  cardDefaults,
  cardFromPreset,
  clampCardNumber,
  hasCard,
  readCard,
  setTextColor,
  setTextFont,
  setTitleColor,
  setTitleFont,
  titleFont,
  writeCard,
} from "@/lib/welcome-cards";
import type { JsonObject } from "@/lib/settings-schema";

const document: JsonObject = {
  WelcomeMessage: { Enabled: false, ChannelID: ["CHANNEL_ID"], DM: { Enabled: false } },
  LeaveMessage: { Enabled: false, ChannelID: ["CHANNEL_ID"] },
};
const [welcome, dm, leave] = CARD_TARGETS;

describe("card numbers", () => {
  it("keeps sizes inside what the bot accepts, as whole numbers", () => {
    expect(clampCardNumber("Width", 5000)).toBe(1600);
    expect(clampCardNumber("Width", 10)).toBe(600);
    expect(clampCardNumber("TitleSize", 64.6)).toBe(65);
    expect(clampCardNumber("Height", Number.NaN)).toBe(320);
  });

  it("starts every design inside those limits", () => {
    for (const preset of CARD_PRESETS) {
      const card = cardFromPreset("welcome", preset.id, true);
      for (const [key, [min, max]] of Object.entries(CARD_RANGES)) {
        const value = card[key];
        expect(typeof value === "number" && value >= min && value <= max, `${preset.id}.${key}`).toBe(true);
      }
    }
  });
});

describe("starting designs", () => {
  it("greets on a welcome card and says goodbye on a leave card", () => {
    expect(cardFromPreset("welcome", "meadow", true)).toMatchObject({ Preset: "meadow", Enabled: true, Title: "Welcome", Subtitle: "{displayName}", Content: "{userMention}" });
    expect(cardFromPreset("leave", "meadow", false)).toMatchObject({ Enabled: false, Title: "Goodbye", Content: "", Footer: "Thanks for being part of {guildName}" });
  });

  it("leaves the blank design without words", () => {
    expect(cardFromPreset("welcome", "blank", false)).toMatchObject({ Title: "", Subtitle: "", Footer: "" });
  });

  it("carries exactly the settings the bot knows", () => {
    const known = Object.keys(cardDefaults()).sort();
    for (const preset of CARD_PRESETS) expect(Object.keys(cardFromPreset("leave", preset.id, true)).sort()).toEqual(known);
  });
});

describe("cards inside the module settings", () => {
  it("adds a card only to the message it belongs to", () => {
    const card = cardFromPreset("welcome", "cookie", true);
    const next = writeCard(document, dm!, card);
    expect(hasCard(next, dm!)).toBe(true);
    expect(hasCard(next, welcome!)).toBe(false);
    expect(hasCard(next, leave!)).toBe(false);
    expect(readCard(next, dm!)).toEqual(card);
    expect(hasCard(document, dm!)).toBe(false);
  });

  it("gives a switched-off blank card where none is saved", () => {
    expect(readCard(document, leave!)).toMatchObject({ Enabled: false, Preset: "blank" });
  });
});

describe("fonts and colours", () => {
  const pastel = cardFromPreset("welcome", "pastel", true);

  it("changes the first line's font without touching the other lines", () => {
    const next = setTitleFont(pastel, "mono");
    expect(titleFont(next)).toBe("mono");
    expect(next["Font"]).toBe("lato");
  });

  it("changes the other lines' font and colour even where the design set them per line", () => {
    const next = setTextColor(setTextFont(pastel, "serif"), "#112233");
    expect(next).toMatchObject({ Font: "serif", SubtitleColor: "#112233" });
    expect(next["TextStyles"]).toMatchObject({ Subtitle: { Font: "serif", Color: "#112233" }, Footer: { Font: "serif", Color: "#112233" }, Title: { Font: "pacifico" } });
  });

  it("does not invent per-line settings on a design that has none", () => {
    const blank = setTextColor(setTitleColor(cardDefaults(), "#445566"), "#778899");
    expect(blank).toMatchObject({ TextColor: "#445566", SubtitleColor: "#778899", TextStyles: {} });
  });
});
