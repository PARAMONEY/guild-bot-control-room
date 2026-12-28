import { describe, expect, it } from "vitest";

import { humanize } from "@/components/dashboard/settings-editor";
import {
  applyState,
  brandingSchema,
  moduleDocumentSchema,
  toggleCommand,
} from "@/lib/settings-schema";

const report = (ok: boolean, reportedAt: string) => ({ ok, issues: [], reportedAt });

describe("whether the bot has applied a change", () => {
  it("shows nothing when nothing was changed", () => {
    expect(applyState(null, report(true, "2026-01-01T00:00:00Z"))).toBe("none");
  });
  it("keeps waiting when the bot's last answer is older than the change", () => {
    expect(applyState("2026-01-02T00:00:00Z", report(true, "2026-01-01T00:00:00Z"))).toBe("waiting");
    expect(applyState("2026-01-02T00:00:00Z", null)).toBe("waiting");
  });
  it("reports applied or rejected once the bot answered after the change", () => {
    expect(applyState("2026-01-02T00:00:00Z", report(true, "2026-01-02T00:00:05Z"))).toBe("applied");
    expect(applyState("2026-01-02T00:00:00Z", report(false, "2026-01-02T00:00:05Z"))).toBe("rejected");
  });
});

describe("command switches", () => {
  it("switching a command off adds it once, switching it on removes it", () => {
    expect(toggleCommand(["meme"], "cat", false)).toEqual(["cat", "meme"]);
    expect(toggleCommand(["cat", "meme"], "cat", false)).toEqual(["cat", "meme"]);
    expect(toggleCommand(["cat", "meme"], "cat", true)).toEqual(["meme"]);
  });
});

describe("branding rules", () => {
  it("treats empty fields as 'leave unchanged'", () => {
    expect(brandingSchema.parse({ username: "  ", brandColor: "" })).toMatchObject({ username: null, brandColor: null });
  });
  it("rejects a one-letter bot name and a colour that is not a hex code", () => {
    expect(brandingSchema.safeParse({ username: "X" }).success).toBe(false);
    expect(brandingSchema.safeParse({ brandColor: "blue" }).success).toBe(false);
    expect(brandingSchema.safeParse({ username: "My Bot", brandColor: "#1769FF" }).success).toBe(true);
  });
});

describe("module settings", () => {
  it("accepts a plain settings tree and rejects unsafe keys", () => {
    expect(moduleDocumentSchema.safeParse({ Tickets: { Enabled: true, Roles: ["1"] } }).success).toBe(true);
    expect(moduleDocumentSchema.safeParse(JSON.parse('{"__proto__": {"x": 1}}')).success).toBe(false);
    expect(moduleDocumentSchema.safeParse(["not", "an", "object"]).success).toBe(false);
  });
  it("turns setting names into readable labels", () => {
    expect(humanize("TicketPanelSettings")).toBe("Ticket Panel Settings");
    expect(humanize("LogsChannelIDs")).toBe("Logs Channel IDs");
    expect(humanize("ChannelID")).toBe("Channel ID");
  });
});
