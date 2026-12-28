import { describe, expect, it } from "vitest";

import { activityExample, activityStateSchema, isStreamingUrl } from "@/lib/bot-activity";
import { channelNameFor, channelNameProblem, decorateName, groupChannels, renameWaitMinutes, splitDecoration } from "@/lib/channels";
import { readHoneyPot, storedIds } from "@/lib/honeypot";
import { toolRequestSchema } from "@/lib/server-tools";
import { channelSchema } from "@/lib/sync-schema";

describe("channel names", () => {
  it("writes text channels the way Discord stores them and leaves the others alone", () => {
    expect(channelNameFor("text", "  General Chat ")).toBe("general-chat");
    expect(channelNameFor("announcement", "Big  News")).toBe("big-news");
    expect(channelNameFor("voice", "Movie Night")).toBe("Movie Night");
    expect(channelNameFor("category", "📌 INFO")).toBe("📌 INFO");
  });

  it("puts an emoji in front of a name", () => {
    expect(decorateName("text", "general", { emoji: "💬", separator: "・", position: "front", replace: true })).toBe("💬・general");
    expect(decorateName("category", "Support", { emoji: "🎫", separator: " ", position: "front", replace: true })).toBe("🎫 Support");
    expect(decorateName("text", "rules", { emoji: "📜", separator: " ", position: "end", replace: true })).toBe("rules-📜");
  });

  it("swaps an emoji the name already has, or adds a second one when asked", () => {
    expect(decorateName("text", "💬・general", { emoji: "🔥", separator: "│", position: "front", replace: true })).toBe("🔥│general");
    expect(decorateName("text", "💬・general", { emoji: "🔥", separator: "", position: "front", replace: false })).toBe("🔥💬・general");
    expect(splitDecoration("🛡️ Staff")).toEqual({ emoji: "🛡️", plain: "Staff" });
    expect(splitDecoration("general")).toEqual({ emoji: "", plain: "general" });
    expect(splitDecoration("🔥")).toEqual({ emoji: "", plain: "🔥" });
  });

  it("refuses empty and over-long names", () => {
    expect(channelNameProblem("")).not.toBeNull();
    expect(channelNameProblem("a".repeat(100))).toBeNull();
    expect(channelNameProblem("a".repeat(101))).not.toBeNull();
  });
});

describe("Discord's rename limit", () => {
  const now = Date.parse("2026-12-28T12:00:00Z");
  const minutesAgo = (minutes: number) => now - minutes * 60_000;

  it("allows two renames in ten minutes and tells how long to wait for a third", () => {
    expect(renameWaitMinutes([], now)).toBeNull();
    expect(renameWaitMinutes([minutesAgo(1)], now)).toBeNull();
    expect(renameWaitMinutes([minutesAgo(7), minutesAgo(1)], now)).toBe(3);
    expect(renameWaitMinutes([minutesAgo(11), minutesAgo(1)], now)).toBeNull();
  });
});

describe("channel list", () => {
  const channel = (id: string, name: string, kind: string, parentId: string | null, position: number) =>
    channelSchema.parse({ id, name, kind, parentId, position });

  it("lists loose channels first, then each category with its channels, voice last", () => {
    const groups = groupChannels([
      channel("5", "Voice", "voice", "2", 0),
      channel("4", "chat", "text", "2", 1),
      channel("2", "COMMUNITY", "category", null, 1),
      channel("1", "INFO", "category", null, 0),
      channel("3", "rules", "text", "1", 0),
      channel("6", "lobby", "text", null, 0),
    ]);
    expect(groups.map((group) => [group.category?.name ?? null, group.channels.map((item) => item.name)])).toEqual([
      [null, ["lobby"]],
      ["INFO", ["rules"]],
      ["COMMUNITY", ["chat", "Voice"]],
    ]);
  });

  it("still reads channels from an older add-on that sends only id, name and kind", () => {
    expect(channelSchema.parse({ id: "1", name: "general", kind: "text" })).toMatchObject({ parentId: null, topic: "", slowMode: 0, editable: true });
  });
});

describe("requests to the bot", () => {
  it("accepts a rename and refuses a change with nothing in it", () => {
    expect(toolRequestSchema.safeParse({ kind: "channel_update", id: "123", name: "general", changes: { name: "💬・general" } }).success).toBe(true);
    expect(toolRequestSchema.safeParse({ kind: "channel_update", id: "123", name: "general", changes: {} }).success).toBe(false);
    expect(toolRequestSchema.safeParse({ kind: "channel_update", id: "abc", name: "general", changes: { name: "x" } }).success).toBe(false);
  });

  it("accepts only Twitch and YouTube https links for a streaming activity", () => {
    const add = (streamingUrl: string | null) =>
      toolRequestSchema.safeParse({ kind: "activity_add", text: "with {members} members", presence: "online", streamingUrl }).success;
    expect(add(null)).toBe(true);
    expect(add("https://twitch.tv/someone")).toBe(true);
    expect(add("https://www.youtube.com/watch?v=1")).toBe(true);
    expect(add("http://twitch.tv/someone")).toBe(false);
    expect(add("https://example.com/twitch.tv")).toBe(false);
    expect(isStreamingUrl("https://nottwitch.tv/x")).toBe(false);
  });

  it("refuses an activity without text or longer than 128 characters", () => {
    const add = (text: string) => toolRequestSchema.safeParse({ kind: "activity_add", text, presence: "idle", streamingUrl: null }).success;
    expect(add("   ")).toBe(false);
    expect(add("a".repeat(128))).toBe(true);
    expect(add("a".repeat(129))).toBe(false);
  });
});

describe("bot activity", () => {
  it("fills live numbers with examples and leaves unknown words alone", () => {
    expect(activityExample("with {members} members")).toBe("with 1,284 members");
    expect(activityExample("{nonsense} {openTickets} open")).toBe("{nonsense} 4 open");
  });

  it("reads what the bot reports, with the bot's own standard values when missing", () => {
    expect(activityStateSchema.parse({})).toMatchObject({ enabled: true, limit: 10, rotationSeconds: 120, activities: [] });
  });
});

describe("Honey Pot settings", () => {
  it("reads the bot's file shape, where an empty list holds one empty text", () => {
    const pot = readHoneyPot({ HoneyPot: { Enabled: false, Channels: [""], BypassRoles: [""], BypassPerms: ["ManageMessages"], Action: "Timeout", TimeoutTime: "5m", LogsChannelID: [""], ConsequenceText: "" } });
    expect(pot).toMatchObject({ enabled: false, channels: [], bypassRoles: [], bypassPerms: ["ManageMessages"], action: "Timeout", timeoutTime: "5m", logChannels: [] });
    expect(storedIds([])).toEqual([""]);
    expect(storedIds(["123"])).toEqual(["123"]);
  });
});
