'use strict';

/**
 * Dashboard Sync add-on
 *
 * Connects the bot to your web dashboard:
 *  - sends a summary of the bot (servers, commands, leaderboard, moderation cases,
 *    tickets, giveaways, suggestions, command usage, daily statistics, channel and
 *    role names) about once a minute;
 *  - picks up what you change in the dashboard (name, avatar, banner, about text,
 *    status, nickname, brand colour, command switches and module settings) within
 *    about 15 seconds and applies it, then reports back whether it worked;
 *  - posts the ticket panels, the verification panel and the Honey Pot warning when
 *    you ask for it on the dashboard's "Panels" page;
 *  - renames, changes and creates channels and categories, and manages the bot's
 *    rotating activities, when you ask for it on the dashboard.
 *
 * Module settings are checked by the bot's own settings checker before they are used;
 * settings it rejects are never applied. The bot's files on disk are not modified.
 *
 * Setup: put this file in the bot's "addons" folder and add to the bot's .env file:
 *   DASHBOARD_SYNC_URL=https://your-dashboard-address
 *   DASHBOARD_SYNC_TOKEN=the key from the dashboard's "Connect bot" page
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

try { require('dotenv').config({ quiet: true }); } catch { /* the bot loads .env itself */ }

const SYNC_EVERY_MS = 60_000;
const SETTINGS_EVERY_MS = 15_000;
const MAX_QUEUED_EVENTS = 500;
const ANALYTICS_DAYS = 120;
const CHANNEL_KINDS = { 0: 'text', 2: 'voice', 4: 'category', 5: 'announcement', 13: 'stage', 15: 'forum', 16: 'forum' };
const TAG = '[DashboardSync]';
const STATE_FILE = path.join(__dirname, '.dashboard-sync-state.json');
const PRIVATE = /token|secret|password|cookie|decryption|^MongoURI$|^WebhookURL$|^SavePath$|^Workers$/i;
const ACTIVITY_TYPES = { playing: 0, listening: 2, watching: 3, custom: 4, competing: 5 };
const NEW_CHANNEL_TYPES = { text: 0, voice: 2, category: 4, announcement: 5, forum: 15 };
const PRESENCES = ['online', 'idle', 'dnd', 'invisible'];

function settings() {
  const url = String(process.env.DASHBOARD_SYNC_URL || '').trim().replace(/\/+$/, '');
  const token = String(process.env.DASHBOARD_SYNC_TOKEN || '').trim();
  return url && token ? { url, token } : null;
}

/** Loads one of the bot's own files, wherever this add-on was placed. */
function botRequire(relative) {
  for (const root of [path.resolve(__dirname, '..'), path.resolve(__dirname, '../..'), process.cwd()]) {
    const file = path.join(root, relative);
    if (!fs.existsSync(`${file}.js`) && !fs.existsSync(path.join(file, 'index.js'))) continue;
    try { return require(file); } catch (error) {
      console.warn(`${TAG} Could not load ${relative}: ${error.message}`);
      return null;
    }
  }
  return null;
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
const clone = (value) => structuredClone(value);
const issuesOf = (error) => (Array.isArray(error?.issues) && error.issues.length ? error.issues : [error?.message || 'Unknown error'])
  .slice(0, 20).map((issue) => clip(issue, 500));

async function post(route, body) {
  const config = settings();
  const response = await fetch(`${config.url}${route}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${config.token}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`Dashboard answered ${response.status} ${detail.slice(0, 200)}`);
  }
  return response.json();
}

async function rows(db, collection, filter, sort, limit) {
  if (!db) return [];
  try {
    return await db.collection(collection).find(filter).sort(sort).limit(limit).toArray();
  } catch (error) {
    console.warn(`${TAG} Could not read ${collection}: ${error.message}`);
    return [];
  }
}

async function aggregate(db, collection, pipeline) {
  if (!db) return [];
  try {
    return await db.collection(collection).aggregate(pipeline).toArray();
  } catch (error) {
    console.warn(`${TAG} Could not read ${collection}: ${error.message}`);
    return [];
  }
}

/** Messages, member count, joins and leaves per day, and what became of new members. */
async function guildAnalytics(db, guildId) {
  const since = new Date(Date.now() - ANALYTICS_DAYS * 86_400_000);
  const perDay = (field) => [
    { $match: { guildId, [field]: { $gte: since } } },
    { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: `$${field}`, timezone: 'UTC' } }, n: { $sum: 1 } } },
  ];
  const [activity, joins, leaves, outcomes] = await Promise.all([
    aggregate(db, 'v2_daily_activity', [
      { $match: { guildId, day: { $gte: since.toISOString().slice(0, 10) } } },
      { $sort: { observedAt: 1 } },
      { $group: { _id: '$day', messages: { $sum: '$messages' }, members: { $last: '$members' } } },
    ]),
    aggregate(db, 'v2_member_cohorts', perDay('joinedAt')),
    aggregate(db, 'v2_member_cohorts', perDay('leftAt')),
    aggregate(db, 'v2_member_cohorts', [
      { $match: { guildId, joinedAt: { $gte: since } } },
      { $group: { _id: { day7: '$day7', day30: '$day30' }, n: { $sum: 1 } } },
    ]),
  ]);

  const days = new Map();
  const dayOf = (key) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(key))) return null;
    if (!days.has(key)) days.set(key, { day: key, messages: 0, members: null, joins: 0, leaves: 0 });
    return days.get(key);
  };
  for (const row of activity) {
    const entry = dayOf(row._id);
    if (!entry) continue;
    entry.messages = number(row.messages);
    entry.members = Number.isFinite(row.members) ? row.members : null;
  }
  for (const row of joins) { const entry = dayOf(row._id); if (entry) entry.joins = number(row.n); }
  for (const row of leaves) { const entry = dayOf(row._id); if (entry) entry.leaves = number(row.n); }

  const retention = { joins: 0, day7: { retained: 0, left: 0, unknown: 0 }, day30: { retained: 0, left: 0, unknown: 0 } };
  for (const row of outcomes) {
    const amount = number(row.n);
    retention.joins += amount;
    for (const period of ['day7', 'day30']) {
      const outcome = row._id?.[period];
      if (Object.hasOwn(retention[period], outcome)) retention[period][outcome] += amount;
    }
  }
  return { daily: [...days.values()].sort((a, b) => a.day.localeCompare(b.day)).slice(-400), retention };
}

function channelList(guild) {
  return [...(guild.channels?.cache?.values() || [])]
    .filter((channel) => CHANNEL_KINDS[channel.type])
    .sort((a, b) => number(a.rawPosition) - number(b.rawPosition))
    .slice(0, 500)
    .map((channel) => {
      let editable = true;
      try { editable = channel.manageable !== false; } catch { /* unknown counts as allowed; Discord has the last word */ }
      return {
        id: String(channel.id),
        name: clip(channel.name, 120),
        kind: CHANNEL_KINDS[channel.type],
        parentId: channel.parentId ? String(channel.parentId) : null,
        position: number(channel.rawPosition),
        topic: clip(channel.topic, 1024),
        slowMode: number(channel.rateLimitPerUser),
        ageRestricted: channel.nsfw === true,
        userLimit: number(channel.userLimit),
        editable,
      };
    });
}

function roleList(guild) {
  return [...(guild.roles?.cache?.values() || [])]
    .filter((role) => role.id !== guild.id)
    .sort((a, b) => number(b.rawPosition) - number(a.rawPosition))
    .slice(0, 250)
    .map((role) => ({
      id: String(role.id),
      name: clip(role.name, 120),
      color: /^#[0-9a-fA-F]{6}$/.test(role.hexColor || '') && role.hexColor !== '#000000' ? role.hexColor : null,
    }));
}

function emojiList(guild) {
  return [...(guild.emojis?.cache?.values() || [])]
    .sort((a, b) => String(a.name).localeCompare(String(b.name)))
    .slice(0, 600)
    .map((emoji) => ({
      id: String(emoji.id),
      name: clip(emoji.name, 32),
      animated: emoji.animated === true,
      url: clip(emoji.imageURL?.({ size: 64 }) || emoji.url || `https://cdn.discordapp.com/emojis/${emoji.id}.${emoji.animated ? 'gif' : 'png'}?size=64`, 300),
    }));
}

/** Turns a picture sent as text back into the file it was. */
function pictureBuffer(value, maxBytes) {
  const match = /^data:image\/(?:png|jpeg|webp|gif);base64,([A-Za-z0-9+/=]+)$/.exec(typeof value === 'string' ? value : '');
  if (!match) return null;
  const data = Buffer.from(match[1], 'base64');
  return data.length > 0 && data.length <= maxBytes ? data : null;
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
    list.push({
      name: clip(data.name || name, 100),
      description: clip(data.description, 300),
      subcommands: subcommands.slice(0, 50),
      locked: entry?.alwaysEnabled === true,
    });
  }
  return list.sort((a, b) => a.name.localeCompare(b.name)).slice(0, 500);
}

async function guildSummary(client, guild, db) {
  const guildId = guild.id;
  const [levels, cases, tickets, giveaways, suggestions, metrics, analytics] = await Promise.all([
    rows(db, 'v2_level_profiles', { guildId }, { totalXp: -1 }, 100),
    rows(db, 'v2_moderation_cases', { guildId }, { createdAt: -1 }, 100),
    rows(db, 'v2_ticket_cases', { guildId }, { ticketNumber: -1 }, 100),
    rows(db, 'v2_giveaways', { guildId }, { endsAt: -1 }, 50),
    rows(db, 'v2_suggestions', { guildId }, { createdAt: -1 }, 100),
    rows(db, 'v2_guild_metrics', { guildId }, {}, 1),
    guildAnalytics(db, guildId),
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
    analytics,
    channels: channelList(guild),
    roles: roleList(guild),
    emojis: emojiList(guild),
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

module.exports = {
  name: 'dashboard-sync',
  version: '2.5.0',
  description: 'Connects the bot to the web dashboard',

  create(context) {
    const client = context.client;
    const baseConfig = context.config || {};

    const loader = botRequire('utils/core/config/config-loader');
    const guildConfig = botRequire('utils/core/config/guild-configuration');
    const components = botRequire('utils/components');
    const installed = botRequire('utils/core/addons/dashboard-installed');
    let otherDashboard = false;
    try { otherDashboard = Boolean(installed?.isDashboardInstalled?.(context.directory)); } catch { /* treat as absent */ }
    // Only one add-on may own the bot's settings; step aside for another dashboard.
    const canControl = Boolean(loader?.normalizeModuleDocument && !otherDashboard);
    const configDirectory = context.configDirectory || loader?.CONFIG_DIRECTORY;

    let state = { revision: null, settings: null, applied: {}, defaultsHash: null };
    try { state = { ...state, ...JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) }; } catch { /* first run */ }
    const saveState = () => {
      try { fs.writeFileSync(STATE_FILE, JSON.stringify(state)); }
      catch (error) { console.warn(`${TAG} Could not remember the dashboard settings: ${error.message}`); }
    };

    const queuedEvents = [];
    let pendingReports = [];
    let pendingResults = [];
    let modules = context.modules || null;
    let hostConfiguration = null;
    let compiled = new Map();
    let disabledCommands = new Set();
    let registry = null;
    let lastError = '';
    const failedNicknames = new Set();
    let rotationActive = false;
    const timers = [];

    // ---- module settings -------------------------------------------------

    const isOperatorSetting = (keys, value) => (guildConfig?.isOperatorSetting
      ? guildConfig.isOperatorSetting(keys, value)
      : keys.some((key) => PRIVATE.test(key)));

    /** Secrets and host-only settings always come from the bot's own files. */
    function withOperatorSettings(document, defaults, prefix = []) {
      const result = clone(document);
      if (!result || typeof result !== 'object' || !defaults || typeof defaults !== 'object') return result;
      for (const [key, value] of Object.entries(defaults)) {
        if (isOperatorSetting([...prefix, key], value)) result[key] = clone(value);
        else if (Object.hasOwn(result, key) && result[key] && typeof result[key] === 'object') {
          result[key] = withOperatorSettings(result[key], value, [...prefix, key]);
        }
      }
      return result;
    }

    function stripOperatorSettings(document, prefix = []) {
      if (Array.isArray(document)) return document.map((item, index) => stripOperatorSettings(item, [...prefix, String(index)]));
      if (!document || typeof document !== 'object') return document;
      return Object.fromEntries(Object.entries(document)
        .filter(([key, value]) => !isOperatorSetting([...prefix, key], value))
        .map(([key, value]) => [key, stripOperatorSettings(value, [...prefix, key])]));
    }

    function recolor(value, color) {
      if (value === '{color}') return color;
      if (Array.isArray(value)) return value.map((item) => recolor(item, color));
      if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, recolor(item, color)]));
      return value;
    }

    function loadDefaults() {
      return loader.loadModuleDocuments({ configDirectory, tolerateModuleErrors: true });
    }

    /** Runs settings through the bot's own checker; throws when the bot would reject them. */
    function validate(name, document) {
      const safe = loader.loadYamlDocuments({ documents: { modules: { [name]: document } } }).modules[name];
      // Card designs for welcome and leave messages are only accepted from a dashboard.
      const result = loader.normalizeModuleDocument(name, safe, { configDirectory, dashboardCanvas: true });
      components?.validateConfiguredViews?.({ modules: { [name]: result }, theme: baseConfig.theme || loader.DEFAULT_THEME });
      return result;
    }

    function compileModules(saved) {
      const reports = [];
      if (!canControl) return reports;
      const color = /^#[0-9a-fA-F]{6}$/.test(saved?.branding?.brandColor || '') ? saved.branding.brandColor : null;
      const next = new Map();
      let defaults;
      try { defaults = loadDefaults(); } catch (error) {
        console.warn(`${TAG} Could not read the bot's module files: ${error.message}`);
        return reports;
      }
      for (const name of Object.keys(loader.MODULE_CONFIG_FILES)) {
        const base = defaults[name];
        const custom = saved?.modules?.[name];
        if (!base || (!custom && !color)) continue;
        const document = custom ? withOperatorSettings(custom, base) : clone(base);
        const key = `module:${name}`;
        try {
          next.set(name, validate(name, color ? recolor(document, color) : document));
          if (custom) reports.push({ key, ok: true, issues: [] });
        } catch (error) {
          if (!custom) continue; // colour only: the module stays on its own settings
          try {
            if (!color) throw error;
            next.set(name, validate(name, document));
            reports.push({ key, ok: true, issues: ['The brand colour could not be used in this module.'] });
          } catch (secondError) {
            if (compiled.has(name)) next.set(name, compiled.get(name));
            reports.push({ key, ok: false, issues: issuesOf(secondError) });
          }
        }
      }
      compiled = next;
      return reports;
    }

    // ---- commands --------------------------------------------------------

    function enabledInFiles(name) {
      const command = registry?.allCommands?.get(name);
      if (command?.alwaysEnabled === true) return true;
      return baseConfig.commands?.[command?.enablement || name] !== false;
    }

    const commandManagement = {
      isEnabled(_guildId, name) {
        if (!enabledInFiles(name)) return false;
        const command = registry?.allCommands?.get(name);
        if (command?.alwaysEnabled === true) return true;
        return !disabledCommands.has(name) && !disabledCommands.has(command?.enablement || name);
      },
      disabledMessage() {
        return baseConfig.language?.Interactions?.CommandDisabled;
      },
      // Commands switched off in commands.yml stay unregistered, exactly as without this add-on.
      prepareRegistry(commandRegistry) {
        registry = commandRegistry;
        for (const [name] of [...commandRegistry.commands]) {
          if (enabledInFiles(name)) continue;
          commandRegistry.commands.delete(name);
          const index = commandRegistry.definitions.findIndex((definition) => definition.name === name);
          if (index >= 0 && !Object.isFrozen(commandRegistry.definitions)) commandRegistry.definitions.splice(index, 1);
        }
      },
    };

    // ---- branding --------------------------------------------------------

    async function keepPresence(branding, issues) {
      // The bot's own rotating activities win over the single status from Branding.
      if (rotationActive) return;
      if (!branding || (!branding.status && !branding.activityType)) return;
      const wanted = {};
      if (branding.status) wanted.status = branding.status;
      if (branding.activityType && branding.activityText) {
        const type = ACTIVITY_TYPES[branding.activityType] ?? 0;
        wanted.activities = [type === 4
          ? { type, name: 'Custom Status', state: branding.activityText }
          : { type, name: branding.activityText }];
      }
      const current = client.user.presence;
      const now = current?.activities?.[0];
      const want = wanted.activities?.[0];
      const sameActivity = !want || (now && now.type === want.type && (want.type === 4 ? now.state === want.state : now.name === want.name));
      const sameStatus = !wanted.status || current?.status === wanted.status
        || (wanted.status === 'invisible' && current?.status === 'offline');
      if (sameActivity && sameStatus) return;
      try { await client.user.setPresence(wanted); } catch (error) { issues?.push(`Status: ${error.message}`); }
    }

    async function keepNickname(saved, issues) {
      const wanted = saved?.nickname || null;
      if (!wanted && !state.applied.nickname) return;
      for (const guild of client.guilds.cache.values()) {
        const me = guild.members?.me;
        if (!me || (me.nickname ?? null) === wanted) continue;
        const attempt = `${guild.id}:${wanted}`;
        if (failedNicknames.has(attempt)) continue;
        try { await me.setNickname(wanted, 'Dashboard branding'); } catch (error) {
          failedNicknames.add(attempt);
          issues?.push(`Nickname in ${clip(guild.name, 60)}: ${error.message}`);
        }
      }
      if (state.applied.nickname !== wanted) { state.applied.nickname = wanted; saveState(); }
    }

    async function applyBranding(saved) {
      const branding = saved?.branding || {};
      const issues = [];

      if (branding.username && client.user.username !== branding.username) {
        try { await client.user.setUsername(branding.username); } catch (error) { issues.push(`Name: ${error.message}`); }
      }

      const description = branding.description ?? null;
      if (description !== (state.applied.description ?? null) && client.application?.edit) {
        try {
          await client.application.edit({ description: description ?? '' });
          state.applied.description = description;
        } catch (error) { issues.push(`About me: ${error.message}`); }
      }

      for (const kind of ['avatar', 'banner']) {
        const stamp = saved?.images?.[kind] ?? null;
        const appliedKey = `${kind}Stamp`;
        if (stamp === (state.applied[appliedKey] ?? null)) continue;
        try {
          const image = stamp ? (await post('/api/public/bot/image', { kind })).dataUrl : null;
          if (kind === 'avatar') await client.user.setAvatar(image);
          else if (typeof client.user.setBanner === 'function') await client.user.setBanner(image);
          else throw new Error('this bot version cannot change its banner');
          state.applied[appliedKey] = stamp;
        } catch (error) { issues.push(`${kind === 'avatar' ? 'Avatar' : 'Banner'}: ${error.message}`); }
      }

      failedNicknames.clear();
      await keepPresence(branding, issues);
      await keepNickname(saved, issues);
      saveState();
      return { key: 'branding', ok: issues.length === 0, issues: issues.slice(0, 20).map((issue) => clip(issue, 500)) };
    }

    function useSavedSettings(saved) {
      disabledCommands = new Set(Array.isArray(saved?.disabledCommands) ? saved.disabledCommands : []);
      const reports = compileModules(saved);
      if (canControl) reports.push({ key: 'commands', ok: true, issues: [] });
      return reports;
    }

    // Settings from the last run apply immediately, before the dashboard is reachable.
    if (state.settings) {
      try { useSavedSettings(state.settings); } catch (error) { console.warn(`${TAG} Saved settings were skipped: ${error.message}`); }
    }

    // ---- panels ----------------------------------------------------------

    const HONEYPOT_PROBLEMS = {
      HONEYPOT_DISABLED: 'Honey Pot is switched off.',
      HONEYPOT_CHANNELS: 'A Honey Pot channel is missing or is not a channel the bot can post in.',
      HONEYPOT_PERMISSIONS: 'The bot needs View Channel, Read Message History, Attach Files and Send Messages in every Honey Pot channel.',
      HONEYPOT_BUSY: 'The bot is still posting the last warning. Try again in a moment.',
      HONEYPOT_MESSAGE_OWNER: 'The saved warning message belongs to someone else. Delete it in Discord and post again.',
      HONEYPOT_CHANGED: 'The Honey Pot settings changed while posting. Post again.',
    };
    const problem = (message) => Object.assign(new Error(message), { friendly: true });

    function actionProblem(error) {
      if (error?.friendly) return error.message;
      if (HONEYPOT_PROBLEMS[error?.code]) return HONEYPOT_PROBLEMS[error.code];
      if (error?.name === 'TicketError' || error?.name === 'VerificationError') return error.message;
      if (Number(error?.code) === 30008 || Number(error?.code) === 30018) return 'This server has no free emoji places left. Remove an emoji or boost the server.';
      if (Number(error?.code) === 50045 || Number(error?.code) === 50138) return 'Discord says the picture is too large for an emoji. Use a smaller one.';
      if (Number(error?.code) === 10014) return 'That emoji is no longer in the server.';
      if (Number(error?.code) === 50013 || Number(error?.code) === 50001 || error?.status === 403) {
        return 'The bot is not allowed to post in that channel. Give it View Channel, Send Messages and Attach Files there.';
      }
      return `The bot could not do that: ${error?.message || 'unknown error'}`;
    }

    async function targetChannel(guild, channelId) {
      const channel = guild.channels.cache.get(String(channelId))
        || await guild.channels.fetch?.(String(channelId)).catch(() => null);
      if (!channel || (channel.guildId && channel.guildId !== guild.id) || typeof channel.send !== 'function') {
        throw problem('That channel no longer exists or is not a text channel.');
      }
      const permissions = guild.members?.me ? channel.permissionsFor?.(guild.members.me) : null;
      if (permissions && !permissions.has(['ViewChannel', 'SendMessages'])) {
        throw problem('The bot is not allowed to post in that channel. Give it View Channel and Send Messages there.');
      }
      return channel;
    }

    async function performAction(action, guild) {
      if (action.kind === 'ticket_panel') {
        const manager = modules?.tickets?.manager;
        const views = botRequire('modules/Tickets/views');
        if (!manager?.config || !views?.buildPanelView || !components?.sendComponentsV2) {
          throw problem('This bot version cannot post ticket panels from the dashboard.');
        }
        const config = manager.config;
        const name = String(action.panel || '');
        if (!config.enabled) throw problem('The ticket system is switched off.');
        if (!config.panels?.[name]) throw problem('That ticket panel is not set up in the bot.');
        if (!Object.values(config.types || {}).some((type) => type.enabled && type.panel === name)) {
          throw problem('That panel has no enabled ticket types.');
        }
        const channel = await targetChannel(guild, action.channelId);
        await components.sendComponentsV2(channel, views.buildPanelView(config, name, manager.panelValues(guild)));
        return `Posted in #${channel.name}`;
      }
      if (action.kind === 'verification_panel') {
        const manager = modules?.verification?.manager;
        if (typeof manager?.postPanel !== 'function') throw problem('This bot version cannot post the verification panel from the dashboard.');
        const channel = await targetChannel(guild, action.channelId);
        const { updated } = await manager.postPanel({ guild, channel });
        return updated ? `Refreshed the panel in #${channel.name}` : `Posted in #${channel.name}`;
      }
      if (action.kind === 'honeypot_warning') {
        const panels = modules?.moderation?.manager?.honeyPotPanels;
        if (typeof panels?.post !== 'function') throw problem('This bot version cannot post the Honey Pot warning from the dashboard.');
        const outcome = await panels.post({ guild });
        if (!outcome.completed) throw problem('The warning could not be posted in any Honey Pot channel. Check the bot\'s permissions there.');
        return outcome.failed
          ? `Posted in ${outcome.completed} channel(s); ${outcome.failed} failed — check the bot's permissions there`
          : `Posted in ${outcome.completed} channel(s)`;
      }
      const details = action.payload && typeof action.payload === 'object' ? action.payload : {};
      if (String(action.kind).startsWith('image_')) return changePictures(action, guild, details);
      if (action.kind === 'card_preview') return drawCard(action, guild, details);
      if (action.kind === 'channel_update' || action.kind === 'channel_create') return changeChannel(action, guild, details);
      if (String(action.kind).startsWith('activity_')) return changeActivity(action, guild, details);
      if (action.kind === 'emoji_add' || action.kind === 'emoji_remove') {
        const NEEDS = 'The bot needs the "Manage Expressions" permission in your server to change emojis.';
        const me = guild.members?.me;
        let allowed = true;
        // Older discord.js versions know this permission under its former name.
        try { allowed = me?.permissions?.has ? me.permissions.has('ManageGuildExpressions') : true; }
        catch { try { allowed = me.permissions.has('ManageEmojisAndStickers'); } catch { allowed = true; } }
        if (!allowed) throw problem(NEEDS);
        try { return await changeEmoji(action, guild, details); }
        catch (error) {
          if (Number(error?.code) === 50013 || Number(error?.code) === 50001) throw problem(NEEDS);
          throw error;
        }
      }
      throw problem('This add-on version does not know that request. Download the newest add-on file.');
    }

    /** Draws a welcome or leave card with the bot's own renderer and sends the picture to the dashboard. */
    async function drawCard(action, guild, details) {
      const canvas = botRequire('modules/WelcomeLeave/canvas');
      const shared = botRequire('modules/WelcomeLeave/shared');
      if (typeof canvas?.renderMemberCanvas !== 'function' || typeof shared?.memberPlaceholderValues !== 'function') {
        throw problem('This bot version cannot draw card previews for the dashboard.');
      }
      // The bot itself stands in for the member, so the card shows a real name and avatar.
      const member = guild.members?.me || await guild.members?.fetchMe?.().catch(() => null);
      if (!member?.user) throw problem('The bot could not find itself in that server. Try again in a moment.');
      const values = await shared.memberPlaceholderValues(member, {
        inviter: { name: client.user.username, count: 0 },
        templates: [],
        theme: baseConfig.theme || loader?.DEFAULT_THEME,
      });
      let drawn;
      try { drawn = await canvas.renderMemberCanvas(details.design, values); }
      catch (error) { throw problem(clip(String(error?.message || 'The bot could not draw this card.'), 400)); }
      const image = `data:image/png;base64,${drawn.buffer.toString('base64')}`;
      if (image.length > 2_700_000) throw problem('This card is too detailed to show here. Use a smaller size or a simpler background; your bot can still send it in Discord.');
      const warnings = (drawn.warnings || []).slice(0, 10).map((warning) => clip(warning, 300));
      await post('/api/public/bot/preview', { id: String(action.id), image, warnings });
      return warnings.length ? warnings.join(' ') : 'Preview drawn';
    }

    /** Gives up waiting, not the change itself: Discord finishes a held-back rename later. */
    function withinSeconds(promise, seconds, message) {
      let timer;
      const late = new Promise((_, reject) => { timer = setTimeout(() => reject(problem(message)), seconds * 1000); });
      promise.catch(() => {});
      return Promise.race([promise, late]).finally(() => clearTimeout(timer));
    }

    async function changeChannel(action, guild, details) {
      const NEEDS = 'The bot needs the "Manage Channels" permission in your server to do this.';
      const me = guild.members?.me;
      const category = (id) => {
        const found = guild.channels.cache.get(String(id));
        if (!found || found.type !== 4) throw problem('That category is no longer in the server.');
        return found;
      };
      try {
        if (action.kind === 'channel_create') {
          const type = NEW_CHANNEL_TYPES[details.type];
          const name = String(details.name || '').trim().slice(0, 100);
          if (type === undefined || !name) throw problem('The new channel needs a name and a kind.');
          let allowed = true;
          try { allowed = me?.permissions?.has ? me.permissions.has('ManageChannels') : true; } catch { allowed = true; }
          if (!allowed) throw problem(NEEDS);
          const options = { name, type, reason: 'Created from the dashboard' };
          if (details.categoryId && type !== 4) options.parent = category(details.categoryId).id;
          const created = await guild.channels.create(options);
          return `Created ${created?.name || name}`;
        }

        const channel = guild.channels.cache.get(String(details.id))
          || await guild.channels.fetch?.(String(details.id)).catch(() => null);
        if (!channel || typeof channel.edit !== 'function') throw problem('That channel is no longer in the server.');
        if (channel.manageable === false) throw problem('The bot is not allowed to change that channel. Give its role Manage Channels there.');
        const changes = details.changes && typeof details.changes === 'object' ? details.changes : {};
        const edit = {};
        if (typeof changes.name === 'string' && changes.name.trim()) edit.name = changes.name.trim().slice(0, 100);
        if (typeof changes.topic === 'string') edit.topic = changes.topic.slice(0, 1024);
        if (Number.isInteger(changes.slowMode)) edit.rateLimitPerUser = Math.min(21_600, Math.max(0, changes.slowMode));
        if (typeof changes.ageRestricted === 'boolean') edit.nsfw = changes.ageRestricted;
        if (Number.isInteger(changes.userLimit)) edit.userLimit = Math.min(99, Math.max(0, changes.userLimit));
        if (changes.categoryId === null) edit.parent = null;
        else if (typeof changes.categoryId === 'string') edit.parent = category(changes.categoryId).id;
        if (!Object.keys(edit).length) throw problem('There was nothing to change.');
        const before = channel.name;
        const renames = edit.name !== undefined || edit.topic !== undefined;
        const work = channel.edit({ ...edit, reason: 'Changed from the dashboard' });
        await (renames
          ? withinSeconds(work, 12, 'Discord is holding this back: a channel\'s name and topic can change only twice every 10 minutes. It should go through by itself once Discord allows it.')
          : work);
        return edit.name !== undefined && edit.name !== before ? `Renamed ${before} to ${edit.name}` : `Changed ${before}`;
      } catch (error) {
        if (error?.friendly) throw error;
        const code = Number(error?.code);
        if (code === 50013 || code === 50001 || error?.status === 403) throw problem(NEEDS);
        if (code === 30013) throw problem('This server already has as many channels as Discord allows.');
        if (code === 50035) throw problem('Discord refused that: the name or one of the settings is not allowed for this kind of channel.');
        if (code === 50024) throw problem('Discord does not allow that for this kind of channel.');
        throw error;
      }
    }

    function activityManager() {
      const manager = modules?.serverStats?.manager;
      return manager?.models?.BotActivity && typeof manager.applyActivity === 'function' ? manager : null;
    }

    function activityConfig(manager, guildId) {
      let config = null;
      try { config = guildId ? manager.configForGuild?.(guildId)?.activity : null; } catch { config = null; }
      return config || manager.config?.activity || {};
    }

    /** The rotation as the bot stores it, for the dashboard's Bot activity page. */
    async function activityState() {
      const manager = activityManager();
      if (!manager) return null;
      const document = await manager.models.BotActivity.findOne({ key: 'global' }).lean();
      const guildId = document?.guildId || client.guilds.cache.values().next().value?.id || null;
      const config = activityConfig(manager, guildId);
      const activities = (document?.activities || []).slice(0, 25).map((activity) => ({
        id: clip(activity.id, 40),
        text: clip(activity.text, 128),
        presence: PRESENCES.includes(activity.presence) ? activity.presence : 'online',
        streamingUrl: activity.streamingUrl ? clip(activity.streamingUrl, 2000) : null,
      })).filter((activity) => activity.id);
      const enabled = config.enabled !== false;
      rotationActive = enabled && activities.length > 0;
      const now = client.user?.presence?.activities?.[0];
      return {
        enabled,
        limit: Math.min(25, Math.max(1, Math.round(number(config.maximumActivities)) || 10)),
        rotationSeconds: Math.round(number(config.rotationIntervalMs) / 1000) || 120,
        guildId: guildId ? String(guildId) : null,
        activities,
        showing: now ? clip(now.type === 4 ? now.state : now.name, 200) || null : null,
        status: clip(client.user?.presence?.status, 20) || null,
      };
    }

    /** Does what the bot's /botactivity command does, on the bot's own list. */
    async function changeActivity(action, guild, details) {
      const manager = activityManager();
      if (!manager) throw problem('This bot version cannot manage its activities from the dashboard.');
      const Model = manager.models.BotActivity;
      let document = await Model.findOne({ key: 'global' });
      const config = activityConfig(manager, document?.guildId || guild.id);
      if (config.enabled === false) throw problem('Bot activity is switched off in the bot\'s settings.');
      // The bot fills words like {members} with the numbers of the server that owns the list.
      const home = () => client.guilds.cache.get(document.guildId) || guild;
      const values = () => {
        const text = String(details.text || '').trim().slice(0, 128);
        const presence = PRESENCES.includes(details.presence) ? details.presence : 'online';
        const streamingUrl = details.streamingUrl ? String(details.streamingUrl).trim() : null;
        const valid = botRequire('modules/ServerStats/manager')?.validStreamingUrl;
        if (!text) throw problem('The activity needs some text.');
        if (streamingUrl && typeof valid === 'function' && !valid(streamingUrl)) {
          throw problem('The streaming link must be an https link to Twitch or YouTube.');
        }
        return { text, presence, streamingUrl };
      };
      const find = () => {
        const activity = document?.activities?.find((entry) => entry.id === String(details.id));
        if (!activity) throw problem('That activity is no longer in the list.');
        return activity;
      };

      if (action.kind === 'activity_add') {
        if (!document) document = new Model({ key: 'global', guildId: guild.id, activities: [] });
        const limit = Math.round(number(config.maximumActivities)) || 10;
        if (document.activities.length >= limit) throw problem(`The bot keeps at most ${limit} activities. Remove one before adding another.`);
        const activity = { id: crypto.randomBytes(5).toString('hex'), ...values(), createdAt: new Date() };
        document.activities.push(activity);
        await document.save();
        rotationActive = true;
        await manager.applyActivity(activity, home());
        return `Added "${activity.text}" and showing it now`;
      }
      if (action.kind === 'activity_edit') {
        const activity = find();
        Object.assign(activity, values());
        await document.save();
        await manager.applyActivity(activity, home());
        return `Changed to "${activity.text}" and showing it now`;
      }
      if (action.kind === 'activity_remove') {
        const activity = find();
        const text = activity.text;
        document.activities.splice(document.activities.indexOf(activity), 1);
        await document.save();
        rotationActive = document.activities.length > 0;
        if (document.activities.length) await manager.applyActivity(document.activities[0], home());
        else await manager.clearPresence?.();
        return `Removed "${text}"`;
      }
      if (action.kind === 'activity_show') {
        const activity = find();
        await manager.applyActivity(activity, home());
        return `Showing "${activity.text}" now; the rotation carries on by itself`;
      }
      if (action.kind === 'activity_clear') {
        if (document) await document.deleteOne();
        manager.activityIndex = 0;
        rotationActive = false;
        await manager.clearPresence?.();
        return 'Removed every activity';
      }
      throw problem('This add-on version does not know that request. Download the newest add-on file.');
    }

    async function changeEmoji(action, guild, details) {
      if (action.kind === 'emoji_add') {
        const name = String(details.name || '');
        const attachment = pictureBuffer(details.image, 256 * 1024);
        if (!/^[A-Za-z0-9_]{2,32}$/.test(name) || !attachment) throw problem('The emoji needs a name and a picture under 256 KB.');
        const emoji = await guild.emojis.create({ attachment, name, reason: 'Added from the dashboard' });
        return `Added :${emoji?.name || name}:`;
      }
      const emoji = guild.emojis.cache.get(String(details.id)) || await guild.emojis.fetch?.(String(details.id)).catch(() => null);
      if (!emoji) throw problem('That emoji is no longer in the server.');
      await emoji.delete('Removed from the dashboard');
      return `Removed :${emoji.name}:`;
    }

    async function changePictures(action, guild, details) {
      if (action.kind === 'image_block' || action.kind === 'image_unblock' || action.kind === 'image_restore') {
        const filter = modules?.moderation?.imageFilter;
        if (typeof filter?.addBuffer !== 'function') throw problem('This bot version cannot manage blocked pictures from the dashboard.');
        try {
          if (action.kind === 'image_block') {
            const data = pictureBuffer(details.image, 4 * 1024 * 1024);
            if (!data) throw problem('The picture did not arrive in one piece. Upload it again.');
            const entry = await filter.addBuffer(guild.id, data, String(client.user.id), String(details.name || 'Blocked picture'));
            return filter.settings(guild.id)?.Enabled === false
              ? `Saved "${entry.name}". Picture blocking is switched off, so nothing is deleted yet.`
              : `Now blocking "${entry.name}"`;
          }
          const id = String(details.id || '');
          if (action.kind === 'image_unblock') {
            if (!await filter.remove(guild.id, id)) throw problem('That picture was not in the list any more.');
            return 'No longer blocked';
          }
          if (!await filter.restore(guild.id, id)) throw problem('That picture is already being blocked.');
          return 'Blocked again';
        } catch (error) {
          // The bot words these problems for people already; database trouble is not for them.
          if (error?.friendly) throw error;
          if (error?.name === 'MongoServerError' || error?.name === 'MongooseError' || error?.code === 'ECONNREFUSED') {
            throw problem('The bot could not reach its database. Try again in a moment.');
          }
          throw problem(clip(String(error?.message || 'The bot could not use that picture.'), 300));
        } finally {
          await sendGallery(guild.id, true).catch(() => {});
        }
      }
      throw problem('This add-on version does not know that request. Download the newest add-on file.');
    }

    // ---- blocked pictures ------------------------------------------------

    const GALLERY_PAGES = 5;
    const gallerySent = new Map();

    /** Sends a server's blocked pictures when they differ from what the dashboard has. */
    async function sendGallery(guildId, force = false) {
      const filter = modules?.moderation?.imageFilter;
      if (typeof filter?.gallery !== 'function') return false;
      const work = async () => {
        const first = await filter.gallery(guildId, 1);
        const entries = [...first.entries];
        for (let page = 2; page <= Math.min(first.pages, GALLERY_PAGES); page++) entries.push(...(await filter.gallery(guildId, page)).entries);
        const signature = `${first.total}:${first.customCount}:${first.limit}:${first.maxImageSizeMB}:${entries.map((entry) => `${entry.id}${entry.active ? '+' : '-'}`).join(',')}`;
        if (!force && gallerySent.get(guildId) === signature) return false;
        await post('/api/public/bot/gallery', {
          guildId: String(guildId),
          total: number(first.total),
          custom: number(first.customCount),
          limit: number(first.limit),
          maxImageSizeMB: number(first.maxImageSizeMB),
          entries: entries.map((entry) => ({
            id: clip(entry.id, 64),
            name: clip(entry.name, 80),
            starter: entry.starter === true,
            active: entry.active !== false,
            preview: typeof entry.preview === 'string' && entry.preview.length <= 40000 && !entry.preview.endsWith('null') ? entry.preview : '',
          })),
        });
        gallerySent.set(guildId, signature);
        return true;
      };
      return typeof hostConfiguration?.run === 'function' ? hostConfiguration.run(guildId, work) : work();
    }

    async function runAction(action) {
      const finish = (ok, message) => ({ id: String(action?.id), ok, message: clip(message, 400) });
      try {
        const guild = client.guilds.cache.get(String(action.guildId));
        if (!guild) return finish(false, 'The bot is not in that server.');
        // Post with the settings of that server, like a command used there would.
        const work = () => performAction(action, guild);
        const message = typeof hostConfiguration?.run === 'function' ? await hostConfiguration.run(guild.id, work) : await work();
        return finish(true, message);
      } catch (error) {
        return finish(false, actionProblem(error));
      }
    }

    async function pollSettings() {
      if (!settings() || !client?.user) return;
      const reports = pendingReports;
      const results = pendingResults;
      pendingReports = [];
      pendingResults = [];
      let answer;
      try { answer = await post('/api/public/bot/settings', { revision: state.revision, reports, actions: true, actionResults: results }); }
      catch (error) {
        pendingReports = [...reports, ...pendingReports].slice(-60);
        pendingResults = [...results, ...pendingResults].slice(-20);
        throw error;
      }

      let outcome = [];
      if (answer.changed) {
        state.revision = answer.revision;
        state.settings = answer.settings;
        saveState();
        outcome = useSavedSettings(answer.settings);
        outcome.push(await applyBranding(answer.settings));
      } else {
        await keepPresence(state.settings?.branding);
        await keepNickname(state.settings);
      }

      // Panels are posted after new settings are in use, so they show the saved design.
      const done = [];
      const asked = Array.isArray(answer.actions) ? answer.actions.slice(0, 20) : [];
      for (const action of asked) done.push(await runAction(action));
      // New and removed emojis should show on the dashboard without waiting a minute.
      if (asked.some((action) => /^(emoji|channel|activity)_/.test(String(action?.kind)))) timers.push(setTimeout(() => { safeSync(); }, 1_500));
      if (!outcome.length && !done.length) return;
      try { await post('/api/public/bot/settings', { revision: state.revision, reports: outcome, actions: false, actionResults: done }); }
      catch { pendingReports = outcome; pendingResults = done; }
    }

    // ---- summary ---------------------------------------------------------

    async function sync() {
      if (!settings() || !client?.user) return;
      const db = database();
      const commands = commandList(client);
      const guilds = [];
      for (const guild of [...client.guilds.cache.values()].slice(0, 50)) {
        if (guild.available === false) continue;
        guilds.push(await guildSummary(client, guild, db));
      }

      let defaults = null;
      let defaultsHash = state.defaultsHash;
      if (canControl) {
        try {
          const documents = loadDefaults();
          const list = Object.keys(loader.MODULE_CONFIG_FILES).filter((name) => documents[name]).map((name) => ({
            module: name,
            label: loader.MODULE_DISPLAY_NAMES?.[name] || name,
            document: stripOperatorSettings(documents[name]),
          }));
          defaultsHash = crypto.createHash('sha256').update(JSON.stringify(list)).digest('hex');
          if (defaultsHash !== state.defaultsHash) defaults = list;
        } catch (error) { console.warn(`${TAG} Could not read the bot's module files: ${error.message}`); }
      }

      let activity = null;
      try { activity = await activityState(); }
      catch (error) { console.warn(`${TAG} Could not read the bot's activities: ${error.message}`); }

      const events = queuedEvents.slice(0, MAX_QUEUED_EVENTS);
      await post('/api/public/bot/sync', {
        bot: {
          id: client.user.id,
          username: clip(client.user.username, 100),
          avatarUrl: client.user.displayAvatarURL?.({ size: 128 }) || null,
          guildCount: client.guilds.cache.size,
          commandCount: commands.length,
          ping: Math.max(0, Math.round(number(client.ws?.ping))),
          startedAt: iso(client.readyAt),
          control: canControl,
        },
        commands,
        guilds,
        events,
        defaults,
        activity,
      });
      queuedEvents.splice(0, events.length);
      if (defaults) { state.defaultsHash = defaultsHash; saveState(); }
      for (const guild of guilds) {
        try { await sendGallery(guild.id); }
        catch (error) { console.warn(`${TAG} Could not send the blocked pictures of ${guild.name}: ${error.message}`); }
      }
    }

    const guarded = (task) => async () => {
      try {
        await task();
        if (lastError) console.log(`${TAG} Connection restored.`);
        lastError = '';
      } catch (error) {
        // Report a repeating problem once instead of every few seconds.
        if (error.message !== lastError) console.warn(`${TAG} Update failed: ${error.message}`);
        lastError = error.message;
      }
    };
    const safeSync = guarded(sync);
    const safePoll = guarded(pollSettings);

    function onInteraction(interaction) {
      if (!interaction?.guildId || !interaction.isChatInputCommand?.()) return;
      if (client.guildJoinPolicy && client.guildJoinPolicy.allows?.(interaction.guildId) === false) return;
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
    }

    return {
      ...(canControl ? {
        configuration: { getModuleConfig: (_guildId, name) => compiled.get(name) },
        commandManagement,
      } : {}),

      async start(started = {}) {
        modules = started.modules || modules;
        hostConfiguration = started.configuration || null;
        if (!settings()) {
          console.warn(`${TAG} DASHBOARD_SYNC_URL and DASHBOARD_SYNC_TOKEN are not set in .env; the dashboard is not connected.`);
          return;
        }
        if (otherDashboard) console.warn(`${TAG} Another dashboard add-on is installed; module settings and command switches stay with it.`);
        client.on('interactionCreate', onInteraction);
        timers.push(setInterval(safeSync, SYNC_EVERY_MS), setInterval(safePoll, SETTINGS_EVERY_MS));
        timers.push(setTimeout(async () => { await safePoll(); await safeSync(); }, 3_000));
        console.log(`${TAG} Connected to the dashboard.`);
      },

      async stop() {
        for (const timer of timers.splice(0)) { clearInterval(timer); clearTimeout(timer); }
        client.off?.('interactionCreate', onInteraction);
      },

      // Exposed for testing.
      _internals: { sync, guildAnalytics, pollSettings, runAction, sendGallery, onInteraction, queuedEvents, get compiled() { return compiled; } },
    };
  },
};
