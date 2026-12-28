'use strict';

/**
 * Dashboard Sync add-on
 *
 * Sends a read-only summary of the bot (servers, commands, leaderboard, moderation
 * cases, tickets, giveaways, suggestions and command usage) to your web dashboard
 * about once a minute. It never changes anything in Discord or in the bot's database.
 *
 * Setup: put this file in the bot's "addons" folder and add to the bot's .env file:
 *   DASHBOARD_SYNC_URL=https://your-dashboard-address
 *   DASHBOARD_SYNC_TOKEN=the key from the dashboard's "Connect bot" page
 */

try { require('dotenv').config({ quiet: true }); } catch { /* the bot loads .env itself */ }

const SYNC_EVERY_MS = 60_000;
const MAX_QUEUED_EVENTS = 500;
const TAG = '[DashboardSync]';

const queuedEvents = [];
let lastError = '';

function settings() {
  const url = String(process.env.DASHBOARD_SYNC_URL || '').trim().replace(/\/+$/, '');
  const token = String(process.env.DASHBOARD_SYNC_TOKEN || '').trim();
  return url && token ? { url, token } : null;
}

function database() {
  try {
    const mongoose = require('mongoose');
    return mongoose.connection?.readyState === 1 ? mongoose.connection.db : null;
  } catch {
    return null;
  }
}

const iso = (value) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};
const clip = (value, max) => String(value ?? '').slice(0, max);
const number = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0);

async function rows(db, collection, filter, sort, limit) {
  if (!db) return [];
  try {
    return await db.collection(collection).find(filter).sort(sort).limit(limit).toArray();
  } catch (error) {
    console.warn(`${TAG} Could not read ${collection}: ${error.message}`);
    return [];
  }
}

function userLookup(client, guild) {
  const find = (id) => guild.members.cache.get(id)?.user || client.users.cache.get(id) || null;
  return {
    async load(ids) {
      const missing = [...new Set(ids)].filter((id) => id && !find(id)).slice(0, 100);
      if (!missing.length) return;
      try { await guild.members.fetch({ user: missing, time: 10_000 }); } catch { /* names stay as IDs */ }
    },
    name: (id) => find(id)?.username || '',
    avatar: (id) => find(id)?.displayAvatarURL?.({ size: 64 }) || null,
  };
}

function commandList(client) {
  const list = [];
  for (const [name, entry] of client.slashCommands || []) {
    const raw = entry?.data || entry?.command?.data || {};
    const data = typeof raw.toJSON === 'function' ? raw.toJSON() : raw;
    if ((data.type ?? 1) !== 1) continue;
    const subcommands = [];
    for (const option of data.options || []) {
      if (option.type === 1) subcommands.push(option.name);
      if (option.type === 2) for (const sub of option.options || []) subcommands.push(`${option.name} ${sub.name}`);
    }
    list.push({ name: clip(data.name || name, 100), description: clip(data.description, 300), subcommands: subcommands.slice(0, 50) });
  }
  return list.sort((a, b) => a.name.localeCompare(b.name)).slice(0, 500);
}

async function guildSummary(client, guild, db) {
  const guildId = guild.id;
  const [levels, cases, tickets, giveaways, suggestions, metrics] = await Promise.all([
    rows(db, 'v2_level_profiles', { guildId }, { totalXp: -1 }, 100),
    rows(db, 'v2_moderation_cases', { guildId }, { createdAt: -1 }, 100),
    rows(db, 'v2_ticket_cases', { guildId }, { ticketNumber: -1 }, 100),
    rows(db, 'v2_giveaways', { guildId }, { endsAt: -1 }, 50),
    rows(db, 'v2_suggestions', { guildId }, { createdAt: -1 }, 100),
    rows(db, 'v2_guild_metrics', { guildId }, {}, 1),
  ]);

  const users = userLookup(client, guild);
  await users.load([
    ...levels.map((row) => row.userId),
    ...tickets.flatMap((row) => [row.userId, row.claimedBy]),
  ]);

  return {
    id: guildId,
    name: clip(guild.name, 200),
    iconUrl: guild.iconURL?.({ size: 128 }) || null,
    memberCount: number(guild.memberCount),
    boostCount: number(guild.premiumSubscriptionCount),
    boostTier: number(guild.premiumTier),
    channelCount: number(guild.channels?.cache?.size),
    roleCount: number(guild.roles?.cache?.size),
    emojiCount: number(guild.emojis?.cache?.size),
    totalMessages: number(metrics[0]?.totalMessages),
    leaderboard: levels.map((row) => ({
      userId: clip(row.userId, 32),
      username: clip(users.name(row.userId), 100),
      avatarUrl: users.avatar(row.userId),
      level: number(row.level),
      totalXp: number(row.totalXp),
      messages: number(row.messageCount),
      voiceSeconds: number(row.voiceSeconds),
    })),
    cases: cases.map((row) => ({
      caseNumber: number(row.caseNumber),
      action: clip(row.action, 40),
      targetId: clip(row.targetId, 32),
      targetTag: clip(row.targetTag, 256),
      actorId: clip(row.actorId, 32),
      actorTag: clip(row.actorTag, 256),
      reason: clip(row.reason, 1000),
      createdAt: iso(row.createdAt),
      expiresAt: iso(row.expiresAt),
    })),
    tickets: tickets.map((row) => ({
      ticketNumber: number(row.ticketNumber),
      userId: clip(row.userId, 32),
      username: clip(users.name(row.userId), 100),
      type: clip(row.ticketType, 100),
      status: clip(row.status, 40),
      priority: clip(row.priority, 40),
      claimedBy: row.claimedBy ? clip(users.name(row.claimedBy) || row.claimedBy, 100) : null,
      createdAt: iso(row.createdAt || row._id?.getTimestamp?.()),
      closedAt: iso(row.closedAt),
    })),
    giveaways: giveaways.map((row) => ({
      id: clip(row.giveawayId, 64),
      prize: clip(row.prize, 300),
      status: clip(row.status, 40),
      winnerCount: number(row.winnerCount),
      entrants: Array.isArray(row.entrants) ? row.entrants.length : 0,
      endsAt: iso(row.endsAt),
    })),
    suggestions: suggestions.map((row) => ({
      id: clip(row.uniqueId, 64),
      text: clip(row.text, 2000),
      authorName: clip(row.authorDisplayName || row.authorName, 100),
      status: clip(row.status, 40),
      upvotes: number(row.upvotes),
      downvotes: number(row.downvotes),
      createdAt: iso(row.createdAt),
    })),
  };
}

async function sync(client) {
  const config = settings();
  if (!config || !client?.user) return;

  const db = database();
  const commands = commandList(client);
  const guilds = [];
  for (const guild of [...client.guilds.cache.values()].slice(0, 50)) {
    if (guild.available === false) continue;
    guilds.push(await guildSummary(client, guild, db));
  }

  const events = queuedEvents.slice(0, MAX_QUEUED_EVENTS);
  const body = {
    bot: {
      id: client.user.id,
      username: clip(client.user.username, 100),
      avatarUrl: client.user.displayAvatarURL?.({ size: 128 }) || null,
      guildCount: client.guilds.cache.size,
      commandCount: commands.length,
      ping: Math.max(0, Math.round(number(client.ws?.ping))),
      startedAt: iso(client.readyAt),
    },
    commands,
    guilds,
    events,
  };

  const response = await fetch(`${config.url}/api/public/bot/sync`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${config.token}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`Dashboard answered ${response.status} ${detail.slice(0, 200)}`);
  }
  queuedEvents.splice(0, events.length);
}

async function safeSync(client) {
  try {
    await sync(client);
    if (lastError) console.log(`${TAG} Connection restored.`);
    lastError = '';
  } catch (error) {
    // Report a repeating problem once instead of every minute.
    if (error.message !== lastError) console.warn(`${TAG} Update failed: ${error.message}`);
    lastError = error.message;
  }
}

module.exports = {
  name: 'DashboardSync',
  version: '1.0.0',
  description: 'Sends a read-only summary of the bot to the web dashboard',
  author: 'Bot Dashboard',

  run: async (client) => {
    if (!settings()) {
      console.warn(`${TAG} DASHBOARD_SYNC_URL and DASHBOARD_SYNC_TOKEN are not set in .env; nothing is sent.`);
      return;
    }
    if (global.__dashboardSyncTimer) clearInterval(global.__dashboardSyncTimer);
    global.__dashboardSyncTimer = setInterval(() => void safeSync(client), SYNC_EVERY_MS);
    setTimeout(() => void safeSync(client), 5_000);
    console.log(`${TAG} Sending updates to the dashboard every minute.`);
  },

  events: {
    'discord:interactionCreate': async ({ interaction }) => {
      if (!interaction?.guildId || !interaction.isChatInputCommand?.()) return;
      const parts = [interaction.commandName];
      try {
        const group = interaction.options.getSubcommandGroup(false);
        const sub = interaction.options.getSubcommand(false);
        if (group) parts.push(group);
        if (sub) parts.push(sub);
      } catch { /* command without subcommands */ }
      queuedEvents.push({
        key: String(interaction.id),
        guildId: String(interaction.guildId),
        userId: String(interaction.user.id),
        username: clip(interaction.user.username, 100),
        avatarUrl: interaction.user.displayAvatarURL?.({ size: 64 }) || null,
        command: clip(parts.join(' '), 200),
        occurredAt: new Date(interaction.createdTimestamp || Date.now()).toISOString(),
      });
      if (queuedEvents.length > MAX_QUEUED_EVENTS) queuedEvents.splice(0, queuedEvents.length - MAX_QUEUED_EVENTS);
    },
  },

  // Exposed for testing.
  _sync: sync,
  _queue: queuedEvents,
};
