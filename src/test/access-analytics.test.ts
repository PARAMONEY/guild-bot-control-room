import { describe, expect, it } from "vitest";

import { allows } from "@/lib/access";
import { dailySeries, lastDays, retentionRate, tally } from "@/lib/analytics-model";
import { moduleEnabled, moduleSwitchPath, parseSettingsFile, pickerKind, searchEntries, setAt } from "@/lib/settings-tools";
import { analyticsSchema } from "@/lib/sync-schema";

describe("access levels", () => {
  it("a viewer can look but not change, an editor can change but not manage the team", () => {
    expect(allows("viewer", "viewer")).toBe(true);
    expect(allows("viewer", "editor")).toBe(false);
    expect(allows("editor", "editor")).toBe(true);
    expect(allows("editor", "admin")).toBe(false);
    expect(allows("admin", "admin")).toBe(true);
  });
  it("someone without access can do nothing", () => {
    expect(allows(null, "viewer")).toBe(false);
  });
});

describe("analytics", () => {
  const today = new Date("2026-03-10T15:00:00Z");
  it("covers every day of the period, ending today", () => {
    expect(lastDays(3, today)).toEqual(["2026-03-08", "2026-03-09", "2026-03-10"]);
  });
  it("counts days without records as zero and keeps unknown member counts empty", () => {
    const analytics = analyticsSchema.parse({
      daily: [{ day: "2026-03-09", messages: 40, members: 120, joins: 3, leaves: 1 }],
    });
    const series = dailySeries(analytics, [{ day: "2026-03-10", uses: 5 }], 3, today);
    expect(series).toEqual([
      { day: "2026-03-08", messages: 0, members: null, joins: 0, leaves: 0, commands: 0 },
      { day: "2026-03-09", messages: 40, members: 120, joins: 3, leaves: 1, commands: 0 },
      { day: "2026-03-10", messages: 0, members: null, joins: 0, leaves: 0, commands: 5 },
    ]);
  });
  it("retention counts only confirmed stays and departures", () => {
    expect(retentionRate({ retained: 3, left: 1 })).toBe(75);
    expect(retentionRate({ retained: 0, left: 0 })).toBeNull();
  });
  it("tallies kinds, most common first", () => {
    expect(tally(["ban", "warn", "warn"])).toEqual([
      { name: "warn", count: 2 },
      { name: "ban", count: 1 },
    ]);
  });
});

describe("module switches", () => {
  it("finds the main switch where the bot keeps it", () => {
    expect(moduleSwitchPath("economy", { Enabled: true, Store: { Enabled: false } })).toEqual(["Enabled"]);
    expect(moduleSwitchPath("tickets", { TicketClosureDM: { Enabled: true }, TicketSettings: { Enabled: true } })).toEqual(["TicketSettings", "Enabled"]);
    expect(moduleSwitchPath("leveling", { LevelingSystem: { Enabled: false } })).toEqual(["LevelingSystem", "Enabled"]);
    expect(moduleSwitchPath("customCommands", { CommandsEnabled: true })).toEqual(["CommandsEnabled"]);
  });
  it("offers no switch for modules with one switch per feature", () => {
    expect(moduleSwitchPath("moderation", { AntiSpam: { Enabled: true }, AntiRaid: { Enabled: false } })).toBeNull();
  });
  it("switching off changes only the switch", () => {
    const document = { Giveaways: { Enabled: true, Emoji: "🎉" }, Logs: { Enabled: true } };
    const next = setAt(document, ["Giveaways", "Enabled"], false);
    expect(next).toEqual({ Giveaways: { Enabled: false, Emoji: "🎉" }, Logs: { Enabled: true } });
    expect(moduleEnabled("giveaways", next)).toBe(false);
  });
});

describe("settings helpers", () => {
  it("offers a channel or role picker only for settings that hold them", () => {
    expect(pickerKind("Log Channel IDs")).toBe("channel");
    expect(pickerKind("Category ID")).toBe("channel");
    expect(pickerKind("Verified Role ID")).toBe("role");
    expect(pickerKind("Support Roles")).toBe("role");
    expect(pickerKind("Channel Name Format")).toBeNull();
  });
  it("search lists settings with the section to open", () => {
    const entries = searchEntries("tickets", "Tickets", { TicketSettings: { SupportRoles: [] } });
    expect(entries).toContainEqual({
      module: "tickets",
      moduleLabel: "Tickets",
      section: "TicketSettings",
      trail: "Ticket Settings › Support Roles",
    });
  });
  it("accepts only settings files from this dashboard", () => {
    const good = JSON.stringify({ kind: "bot-dashboard-settings", version: 1, exportedAt: "2026-01-01", modules: { tickets: { A: 1 } } });
    expect(parseSettingsFile(good).ok).toBe(true);
    expect(parseSettingsFile("not json").ok).toBe(false);
    expect(parseSettingsFile(JSON.stringify({ modules: {} })).ok).toBe(false);
    expect(parseSettingsFile(JSON.stringify({ kind: "bot-dashboard-settings", version: 1, exportedAt: "x", modules: {} })).ok).toBe(false);
  });
});
