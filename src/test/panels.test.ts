import { describe, expect, it } from "vitest";

import { ACTION_TIMEOUT_MS, actionState, honeyPotInfo, ticketPanelPreview, ticketTypes, verificationPreview } from "@/lib/panels";
import { PART_KINDS, isPartList, newPart, partChoices, partText } from "@/lib/message-parts";
import type { JsonObject, JsonValue } from "@/lib/settings-schema";
import { settingsPollSchema } from "@/lib/settings-schema";

const type = (panel: string, label: string, extra: JsonObject = {}): JsonObject => ({
  Enabled: true,
  Panel: panel,
  Name: label,
  Button: { Label: label, Emoji: "🎫", Style: "Primary", Description: `${label} help` },
  ...extra,
});

const tickets = (settings: JsonObject, design: JsonValue[]): JsonObject => ({
  TicketSettings: settings,
  TicketPanelSettings: { Panel1: { SelectMenuPlaceholder: "Pick one", Components: design } },
  TicketTypes: { General: type("Panel1", "General"), Billing: type("Panel1", "Billing"), Other: type("Panel2", "Other"), Off: type("Panel1", "Off", { Enabled: false }) },
});

const parts = (preview: JsonObject) => preview["Components"] as JsonObject[];
const text = { Type: "text_display", Content: "Hello" };

describe("ticket panel preview", () => {
  it("adds a dropdown with the panel's enabled types when dropdowns are on", () => {
    const preview = parts(ticketPanelPreview(tickets({ UseSelectMenu: true }, [text]), "Panel1"));
    expect(preview).toHaveLength(2);
    const select = (preview[1]?.["Components"] as JsonObject[])[0];
    expect(select?.["Type"]).toBe("string_select");
    expect(select?.["Placeholder"]).toBe("Pick one");
    expect((select?.["Options"] as JsonObject[]).map((o) => o["Label"])).toEqual(["General", "Billing"]);
  });

  it("adds one button per type when dropdowns are off", () => {
    const preview = parts(ticketPanelPreview(tickets({ UseSelectMenu: false }, [text]), "Panel1"));
    expect((preview[1]?.["Components"] as JsonObject[]).map((b) => [b["Type"], b["Label"]])).toEqual([["button", "General"], ["button", "Billing"]]);
  });

  it("places controls where the design asks and adds none after it", () => {
    const design = [{ Type: "container", Components: [text, { Type: "text_display", Content: "{button_Billing}" }] }];
    const preview = parts(ticketPanelPreview(tickets({ UseSelectMenu: true }, design), "Panel1"));
    expect(preview).toHaveLength(1);
    const inner = preview[0]?.["Components"] as JsonObject[];
    expect(inner[1]?.["Type"]).toBe("action_row");
    expect((inner[1]?.["Components"] as JsonObject[]).map((b) => b["Label"])).toEqual(["Billing"]);
  });

  it("follows the saved type order", () => {
    expect(ticketTypes(tickets({ TypeOrder: ["Billing"] }, [])).map((t) => t.key)).toEqual(["Billing", "General", "Other"]);
  });
});

describe("other panels", () => {
  it("puts the verify button inside the last container", () => {
    const preview = parts(verificationPreview({ Button: { Label: "Verify me" }, Panel: { Components: [{ Type: "container", Components: [text] }] } }));
    const inner = preview[0]?.["Components"] as JsonObject[];
    expect(((inner[1]?.["Components"] as JsonObject[])[0])?.["Label"]).toBe("Verify me");
  });

  it("ignores Honey Pot channels that are not set", () => {
    const info = honeyPotInfo({ HoneyPot: { Enabled: true, Channels: ["CHANNEL_ID", "123456789012345678", ""] } });
    expect(info).toEqual({ enabled: true, channelIds: ["123456789012345678"], preview: null });
  });
});

describe("requests to the bot", () => {
  const now = Date.parse("2026-12-28T10:00:00Z");
  it("count as unanswered once the bot had three minutes", () => {
    const at = (ms: number) => new Date(now - ms).toISOString();
    expect(actionState("pending", at(10_000), now)).toBe("waiting");
    expect(actionState("sent", at(ACTION_TIMEOUT_MS + 1_000), now)).toBe("unanswered");
    expect(actionState("done", at(ACTION_TIMEOUT_MS + 1_000), now)).toBe("done");
    expect(actionState("failed", at(0), now)).toBe("failed");
  });

  it("are only handed to add-on versions that ask for them", () => {
    expect(settingsPollSchema.parse({ revision: 1 }).actions).toBe(false);
    expect(settingsPollSchema.safeParse({ actionResults: [{ id: "nope", ok: true }] }).success).toBe(false);
  });
});

describe("message parts", () => {
  it("keep the written text when a part changes kind", () => {
    const section = newPart("section", "Hello there");
    expect(partText(section)).toBe("Hello there");
    expect(newPart("text_display", partText(section))).toEqual({ Type: "text_display", Content: "Hello there" });
  });

  it("offer a box only at the top of a message, never inside another box", () => {
    expect(partChoices([{ Type: "container" }])).toContain("container");
    expect(partChoices([{ Type: "text_display" }])).not.toContain("container");
    expect(PART_KINDS).not.toContain("Image");
  });

  it("are recognised only in a message's own list of parts", () => {
    expect(isPartList("Components", [{ Type: "text_display" }])).toBe(true);
    expect(isPartList("Questions", [{ Type: "Short" }])).toBe(false);
  });
});
