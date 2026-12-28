import { describe, expect, it } from "vitest";

import { syncPayloadSchema } from "@/lib/sync-schema";
import { generateToken, hashToken } from "@/lib/token";

const bot = { id: "1", username: "Bot", avatarUrl: null, guildCount: 1, commandCount: 0, ping: 20, startedAt: null };

describe("bot updates", () => {
  it("accepts a minimal update and fills in empty lists", () => {
    const parsed = syncPayloadSchema.parse({ bot, guilds: [{ id: "123", name: "Server" }] });
    expect(parsed.guilds[0]?.leaderboard).toEqual([]);
    expect(parsed.events).toEqual([]);
  });

  it("rejects more than 100 leaderboard rows for one server", () => {
    const leaderboard = Array.from({ length: 101 }, (_, i) => ({ userId: String(i) }));
    const result = syncPayloadSchema.safeParse({ bot, guilds: [{ id: "123", leaderboard }] });
    expect(result.success).toBe(false);
  });

  it("rejects a command event without a real date", () => {
    const event = { key: "1", guildId: "123", userId: "5", command: "help", occurredAt: "soon" };
    expect(syncPayloadSchema.safeParse({ bot, guilds: [], events: [event] }).success).toBe(false);
  });
});

describe("connection keys", () => {
  it("are unique and stored only as a hash that differs from the key", async () => {
    const a = generateToken();
    const b = generateToken();
    expect(a).not.toBe(b);
    expect(a.startsWith("dsk_")).toBe(true);
    const hash = await hashToken(a);
    expect(hash).toHaveLength(64);
    expect(hash).not.toContain(a.slice(4));
    expect(await hashToken(a)).toBe(hash);
  });
});
