/**
 * Autonomous guild mind — scans roles, channels, members, scrapes chats
 * into data/temp/memory for cognitive use.
 */
import { ChannelType } from "discord.js";
import { logger } from "../../../utils/logger.js";
import {
  scanGuildInventory,
  saveInventoryFile,
  GUILD_ID,
  FROZEN_CATEGORY_ID,
  KNOWN_CHANNELS,
} from "../../lib/guild-snapshot.js";
import { fetchChannelMessages } from "../../lib/chat-extract.js";
import {
  writeGuildDump,
  writeChatDump,
  appendSnippets,
  writeHotTopics,
  saveMemoryIndex,
  getMemoryRoot,
} from "./memoryBank.js";
import { rebuildAnalysisIndex } from "./analyzer.js";
import { rebuildVortexLore, VORTEX_CHANNEL_IDS } from "./vortexLore.js";
import { refreshMentionCaches } from "./mentions.js";

const DEFAULT_MSGS_PER_CHANNEL = 150;
const VORTEX_MSGS_PER_CHANNEL = 220;
const MAX_CHANNELS_PER_PASS = 28;
const SCAN_COOLDOWN_MS = 10 * 60_000;
const LIVE_NOTE_BUFFER = 60;

let lastFullScanAt = 0;
let scanning = false;
/** @type {{ channelId: string, authorId: string, authorName: string, text: string, iso: string }[]} */
const liveBuffer = [];

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

/** Clear a stuck scan lock (crash / kill mid-pass). */
export function resetGuildMindLock() {
  scanning = false;
}

/**
 * Owner force refresh — waits out a busy scan, clears stuck locks, ignores cooldown.
 */
export async function forceGuildMindRefresh(client, opts = {}) {
  // Wait briefly if another pass is mid-flight
  for (let i = 0; i < 16 && scanning; i += 1) {
    await sleep(1500);
  }
  if (scanning) resetGuildMindLock();

  return runGuildMindScan(client, {
    ...opts,
    force: true,
    messagesPerChannel: opts.messagesPerChannel || 120,
  });
}

function serializeMsg(message) {
  const created = message.createdAt;
  return {
    id: message.id,
    ts: created.getTime(),
    iso: created.toISOString(),
    authorId: message.author?.id || null,
    authorTag: message.author?.tag || null,
    authorName:
      message.member?.displayName ||
      message.author?.globalName ||
      message.author?.username ||
      null,
    content: message.content || "",
    attachments: [...(message.attachments?.values?.() || [])].map((a) => ({
      name: a.name,
      url: a.url,
      contentType: a.contentType,
    })),
    replyTo: message.reference?.messageId || null,
    isBot: !!message.author?.bot,
  };
}

function formatLine(message) {
  const created = message.createdAt;
  const time = created.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const name =
    message.member?.displayName ||
    message.author?.globalName ||
    message.author?.username ||
    "unknown";
  const tag = message.author?.bot ? `${name} [BOT]` : name;
  const content =
    String(message.content || "").trim() ||
    (message.attachments?.size ? `[${message.attachments.size} attachment(s)]` : "");
  return `[${time}] ${tag}: ${content}`;
}

function extractHotTopics(snippets) {
  const counts = new Map();
  const stop = new Set([
    "that",
    "this",
    "with",
    "have",
    "just",
    "like",
    "from",
    "they",
    "what",
    "when",
    "your",
    "about",
    "there",
    "here",
    "yeah",
    "okay",
    "dont",
    "doesn't",
    "will",
    "would",
    "could",
    "should",
    "been",
    "were",
    "also",
    "than",
    "then",
    "them",
    "into",
    "some",
    "only",
    "really",
    "gonna",
    "wanna",
  ]);

  for (const s of snippets) {
    const words = String(s.text || "")
      .toLowerCase()
      .replace(/[^\w\s']/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 3 && !stop.has(w) && !/^\d+$/.test(w));
    for (const w of words) counts.set(w, (counts.get(w) || 0) + 1);
  }

  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 24)
    .map(([word, count]) => ({ word, count }));
}

async function collectMembers(guild) {
  try {
    await guild.members.fetch();
  } catch (error) {
    logger.warn("guildMind members fetch partial", error?.message || error);
  }

  return [...guild.members.cache.values()]
    .map((m) => ({
      id: m.id,
      username: m.user.username,
      displayName: m.displayName,
      globalName: m.user.globalName || null,
      bot: m.user.bot,
      roles: [...m.roles.cache.keys()].filter((id) => id !== guild.id),
      joinedAt: m.joinedAt?.toISOString() || null,
      status: m.presence?.status || "unknown",
    }))
    .sort((a, b) => a.displayName.localeCompare(b.displayName));
}

function isVortexChannel(ch) {
  return (
    ch.parentId === FROZEN_CATEGORY_ID ||
    VORTEX_CHANNEL_IDS.includes(ch.id) ||
    ch.id === KNOWN_CHANNELS["devlog-vortex"] ||
    ch.id === KNOWN_CHANNELS["progress-vortex"] ||
    ch.id === KNOWN_CHANNELS["announcements-vortex"]
  );
}

function pickTextChannels(guild) {
  const all = [...guild.channels.cache.values()].filter(
    (ch) =>
      (ch.type === ChannelType.GuildText ||
        ch.type === ChannelType.GuildAnnouncement ||
        ch.type === ChannelType.PublicThread) &&
      ch.viewable &&
      ch.isTextBased?.(),
  );

  // Always force-include VORTEX category (devlog / progress / announcements)
  const vortex = all.filter(isVortexChannel);
  const rest = all
    .filter((ch) => !isVortexChannel(ch))
    .sort((a, b) => (b.lastMessageId || "0").localeCompare(a.lastMessageId || "0"));

  const merged = [...vortex, ...rest];
  const seen = new Set();
  const out = [];
  for (const ch of merged) {
    if (seen.has(ch.id)) continue;
    seen.add(ch.id);
    out.push(ch);
    if (out.length >= MAX_CHANNELS_PER_PASS) break;
  }
  return out;
}

/**
 * Full autonomous pass: inventory + members + chat dumps → temp memory.
 */
export async function runGuildMindScan(client, opts = {}) {
  if (scanning) return { ok: false, reason: "busy" };
  const force = !!opts.force;
  if (!force && Date.now() - lastFullScanAt < SCAN_COOLDOWN_MS) {
    return { ok: false, reason: "cooldown", nextInMs: SCAN_COOLDOWN_MS - (Date.now() - lastFullScanAt) };
  }

  scanning = true;
  const t0 = Date.now();

  try {
    let guild =
      client.guilds.cache.get(GUILD_ID) ||
      client.guilds.cache.first() ||
      null;

    if (!guild && GUILD_ID) {
      guild = await client.guilds.fetch(GUILD_ID).catch(() => null);
    }
    if (!guild) {
      return { ok: false, reason: "no-guild" };
    }

    await guild.channels.fetch().catch(() => null);
    await guild.roles.fetch().catch(() => null);

    const inventory = scanGuildInventory(guild);
    saveInventoryFile(inventory);

    const members = await collectMembers(guild);
    writeGuildDump({ inventory, members });

    const channels = pickTextChannels(guild);
    const snippets = [];
    let dumps = 0;

    for (const channel of channels) {
      try {
        const per =
          opts.messagesPerChannel ||
          (isVortexChannel(channel) ? VORTEX_MSGS_PER_CHANNEL : DEFAULT_MSGS_PER_CHANNEL);
        const msgs = await fetchChannelMessages(channel, per);
        if (!msgs.length) continue;

        const rows = msgs.map(serializeMsg);
        const transcript = msgs.map(formatLine).join("\n");
        writeChatDump(
          {
            guildId: guild.id,
            guildName: guild.name,
            channelId: channel.id,
            channelName: channel.name,
            parentId: channel.parentId || null,
            vortexCategory: isVortexChannel(channel),
          },
          rows,
          transcript,
        );
        dumps += 1;

        for (const m of rows.slice(-8)) {
          if (m.isBot || !m.content?.trim()) continue;
          snippets.push({
            channelId: channel.id,
            channelName: channel.name,
            authorId: m.authorId,
            authorName: m.authorName,
            text: String(m.content).slice(0, 160),
            iso: m.iso,
          });
        }
      } catch (error) {
        logger.warn(`guildMind chat dump failed #${channel.name}`, error?.message || error);
      }
    }

    // Flush live buffer into snippets
    for (const live of liveBuffer.splice(0, liveBuffer.length)) {
      snippets.unshift(live);
    }

    appendSnippets(snippets);
    const hot = extractHotTopics(snippets);
    writeHotTopics(hot);
    const analysis = rebuildAnalysisIndex();
    const lore = rebuildVortexLore();
    refreshMentionCaches();

    const index = saveMemoryIndex({
      guildId: guild.id,
      guildName: guild.name,
      channelCount: inventory.channels?.length || 0,
      roleCount: inventory.roles?.length || 0,
      memberCount: members.length,
      chatDumps: dumps,
      humanMessages: analysis.humanMessages || 0,
      vortexHeadlines: lore.headlines?.length || 0,
      scanMs: Date.now() - t0,
      root: getMemoryRoot(),
      hotTopicPreview: hot.slice(0, 8).map((t) => t.word),
      topSpeakers: (analysis.topSpeakers || []).slice(0, 5).map((s) => s.authorName),
    });

    lastFullScanAt = Date.now();
    logger.info(
      `guildMind scan · ${guild.name} · ${index.channelCount} ch · ${index.roleCount} roles · ${index.memberCount} members · ${dumps} dumps · ${analysis.humanMessages || 0} msgs · vortex lore ${lore.headlines?.length || 0} · ${index.scanMs}ms → ${getMemoryRoot()}`,
    );

    return { ok: true, index, dumps };
  } catch (error) {
    logger.error("guildMind scan failed", error);
    return { ok: false, reason: "error", error: String(error?.message || error) };
  } finally {
    scanning = false;
  }
}

/** Live ingest — every message feeds short-term cognitive buffer + periodic flush. */
export function noteLiveChat(message) {
  if (!message?.guild || message.author?.bot) return;
  const text = String(message.content || "").trim();
  if (!text) return;

  liveBuffer.unshift({
    channelId: message.channelId,
    channelName: message.channel?.name || null,
    authorId: message.author.id,
    authorName: message.member?.displayName || message.author.username,
    text: text.slice(0, 160),
    iso: new Date(message.createdTimestamp || Date.now()).toISOString(),
  });

  if (liveBuffer.length > LIVE_NOTE_BUFFER) liveBuffer.length = LIVE_NOTE_BUFFER;

  if (liveBuffer.length >= 12 && Math.random() < 0.2) {
    appendSnippets(liveBuffer.splice(0, 12));
  }
}

export function startGuildMind(client) {
  const boot = () => {
    runGuildMindScan(client, { force: true }).catch((e) =>
      logger.warn("guildMind boot scan", e?.message || e),
    );
  };

  if (client.isReady()) boot();
  else client.once("ready", boot);

  // Recurring autonomous refresh
  const timer = setInterval(() => {
    runGuildMindScan(client).catch((e) => logger.warn("guildMind interval", e?.message || e));
  }, SCAN_COOLDOWN_MS);

  if (typeof timer.unref === "function") timer.unref();

  logger.info(`guildMind armed · memory root ${getMemoryRoot()}`);
  return { runGuildMindScan, getMemoryRoot };
}

export function getGuildMindStatus() {
  return {
    scanning,
    lastFullScanAt,
    liveBuffer: liveBuffer.length,
    root: getMemoryRoot(),
  };
}
