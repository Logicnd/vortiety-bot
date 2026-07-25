/**
 * Deep analysis over guild + chat dumps — search, speakers, channel briefs.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync, mkdirSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import {
  loadGuildChannels,
  loadGuildMembers,
  loadGuildRoles,
  loadHotTopics,
  loadMemoryIndex,
  gatherRecentChatContext,
} from "./memoryBank.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const MEMORY_ROOT = join(__dirname, "..", "..", "..", "..", "data", "temp", "memory");
const ANALYSIS_PATH = join(MEMORY_ROOT, "topics", "analysis.json");

const STOP = new Set(
  "that this with have just like from they what when your about there here yeah okay dont will would could should been were also than then them into some only really gonna wanna its the and for are was you but not youre thats theyre".split(
    " ",
  ),
);

function readJson(path, fallback = null) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return fallback;
  }
}

function tokenize(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^\w\s']/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP.has(w) && !/^\d+$/.test(w));
}

function loadAllChatMessages() {
  const chatsDir = join(MEMORY_ROOT, "chats");
  if (!existsSync(chatsDir)) return [];

  const out = [];
  for (const folder of readdirSync(chatsDir, { withFileTypes: true })) {
    if (!folder.isDirectory()) continue;
    const meta = readJson(join(chatsDir, folder.name, "meta.json"), {}) || {};
    const rows = readJson(join(chatsDir, folder.name, "messages.json"), []) || [];
    const channelId = meta.channelId || folder.name.split("_")[0];
    const channelName = meta.channelName || meta.name || folder.name;
    for (const m of rows) {
      if (!m?.content?.trim()) continue;
      out.push({
        ...m,
        channelId,
        channelName,
        folder: folder.name,
      });
    }
  }
  return out;
}

/** Rebuild analysis index from dumps. Call after guildMind scan. */
export function rebuildAnalysisIndex() {
  const messages = loadAllChatMessages();
  const speakers = new Map();
  const channelStats = new Map();
  const bigrams = new Map();
  const mentions = [];

  for (const m of messages) {
    if (m.isBot) continue;
    const sid = m.authorId || "unknown";
    const sp = speakers.get(sid) || {
      authorId: sid,
      authorName: m.authorName || "unknown",
      count: 0,
      channels: {},
      lastText: "",
      lastIso: null,
      samples: [],
    };
    sp.count += 1;
    sp.authorName = m.authorName || sp.authorName;
    sp.lastText = String(m.content).slice(0, 140);
    sp.lastIso = m.iso;
    sp.channels[m.channelId] = (sp.channels[m.channelId] || 0) + 1;
    if (sp.samples.length < 5) sp.samples.push(String(m.content).slice(0, 100));
    speakers.set(sid, sp);

    const cs = channelStats.get(m.channelId) || {
      channelId: m.channelId,
      channelName: m.channelName,
      count: 0,
      uniqueAuthors: new Set(),
      lastIso: null,
      samples: [],
    };
    cs.count += 1;
    cs.channelName = m.channelName || cs.channelName;
    cs.uniqueAuthors.add(sid);
    cs.lastIso = m.iso;
    if (cs.samples.length < 6 && !m.isBot) {
      cs.samples.push({
        authorName: m.authorName,
        text: String(m.content).slice(0, 100),
        iso: m.iso,
      });
    }
    channelStats.set(m.channelId, cs);

    const words = tokenize(m.content);
    for (let i = 0; i < words.length - 1; i++) {
      const bg = `${words[i]} ${words[i + 1]}`;
      bigrams.set(bg, (bigrams.get(bg) || 0) + 1);
    }

    if (/\b(vortex|v07|vp|economy|midnight|guestbook|extension|bug|help)\b/i.test(m.content)) {
      mentions.push({
        authorName: m.authorName,
        channelName: m.channelName,
        text: String(m.content).slice(0, 120),
        iso: m.iso,
      });
    }
  }

  const topSpeakers = [...speakers.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 25)
    .map((s) => ({
      ...s,
      channels: s.channels,
      topChannelId: Object.entries(s.channels).sort((a, b) => b[1] - a[1])[0]?.[0] || null,
    }));

  const channels = [...channelStats.values()]
    .map((c) => ({
      channelId: c.channelId,
      channelName: c.channelName,
      count: c.count,
      uniqueAuthors: c.uniqueAuthors.size,
      lastIso: c.lastIso,
      samples: c.samples,
    }))
    .sort((a, b) => b.count - a.count);

  const phrases = [...bigrams.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 40)
    .map(([phrase, count]) => ({ phrase, count }));

  const analysis = {
    rebuiltAt: new Date().toISOString(),
    messageCount: messages.length,
    humanMessages: messages.filter((m) => !m.isBot).length,
    topSpeakers,
    channels,
    phrases,
    productMentions: mentions.slice(-30).reverse(),
    hotTopics: loadHotTopics(),
  };

  mkdirSync(dirname(ANALYSIS_PATH), { recursive: true });
  writeFileSync(ANALYSIS_PATH, `${JSON.stringify(analysis, null, 2)}\n`, "utf8");
  return analysis;
}

export function loadAnalysis() {
  return readJson(ANALYSIS_PATH, null);
}

/** Full-text-ish search across dumped chats. Empty query + author/channel = recent lines. */
export function searchChatMemory(query, { limit = 8, authorId = null, channelId = null } = {}) {
  const q = String(query || "").toLowerCase().trim();
  const tokens = q.length >= 2 ? tokenize(q) : [];
  const messages = loadAllChatMessages().filter((m) => !m.isBot);
  const recentOnly = !q && (authorId || channelId);

  const scored = [];
  for (const m of messages) {
    if (authorId && m.authorId !== authorId) continue;
    if (channelId && m.channelId !== channelId) continue;
    const hay = String(m.content || "").toLowerCase();
    let score = 0;
    if (recentOnly) {
      score = 1;
    } else {
      if (!q || q.length < 2) continue;
      if (hay.includes(q)) score += 5;
      for (const t of tokens) {
        if (hay.includes(t)) score += 1;
      }
      if (score <= 0) continue;
    }
    scored.push({
      score,
      authorId: m.authorId,
      authorName: m.authorName,
      channelId: m.channelId,
      channelName: m.channelName,
      text: String(m.content).slice(0, 180),
      iso: m.iso,
      ts: m.ts || Date.parse(m.iso || 0) || 0,
    });
  }

  if (recentOnly) {
    return scored.sort((a, b) => b.ts - a.ts).slice(0, limit);
  }
  return scored.sort((a, b) => b.score - a.score || b.ts - a.ts).slice(0, limit);
}

export function getSpeakerProfile(query) {
  const members = loadGuildMembers().members || [];
  const analysis = loadAnalysis();
  const q = String(query || "").toLowerCase().trim();
  if (!q) return null;

  const idMatch = q.match(/\b(\d{17,20})\b/);
  let member = null;
  if (idMatch) member = members.find((m) => m.id === idMatch[1]);
  if (!member) {
    member = members.find(
      (m) =>
        m.username?.toLowerCase() === q ||
        m.displayName?.toLowerCase() === q ||
        m.username?.toLowerCase().includes(q) ||
        m.displayName?.toLowerCase().includes(q),
    );
  }
  if (!member && analysis?.topSpeakers) {
    const sp = analysis.topSpeakers.find(
      (s) => s.authorName?.toLowerCase() === q || s.authorName?.toLowerCase().includes(q),
    );
    if (sp) {
      member = members.find((m) => m.id === sp.authorId) || {
        id: sp.authorId,
        username: sp.authorName,
        displayName: sp.authorName,
        roles: [],
        bot: false,
      };
    }
  }
  if (!member) return null;

  const roles = loadGuildRoles().roles || [];
  const roleNames = (member.roles || [])
    .map((id) => roles.find((r) => r.id === id)?.name)
    .filter(Boolean);

  const speaker =
    analysis?.topSpeakers?.find((s) => s.authorId === member.id) || null;
  const recentHits = searchChatMemory("", { limit: 5, authorId: member.id });
  const samples = speaker?.samples || recentHits.map((h) => h.text);

  return {
    member,
    roleNames,
    speaker,
    samples,
    recentHits,
  };
}

export function getChannelBrief(channelIdOrName) {
  const { channels, categories } = loadGuildChannels();
  const all = [...(channels || []), ...(categories || [])];
  const q = String(channelIdOrName || "").toLowerCase().trim();
  const idMatch = q.match(/\b(\d{17,20})\b/);
  const ch =
    (idMatch && all.find((c) => c.id === idMatch[1])) ||
    all.find((c) => c.name?.toLowerCase() === q || c.name?.toLowerCase().includes(q.replace(/^#/, "")));

  if (!ch) return null;

  const parent = categories?.find((c) => c.id === ch.parentId) || all.find((c) => c.id === ch.parentId);
  const analysis = loadAnalysis();
  const stats = analysis?.channels?.find((c) => c.channelId === ch.id);
  const recentInCh = searchChatMemory("", { limit: 4, channelId: ch.id });
  const samples = stats?.samples?.length
    ? stats.samples
    : recentInCh.map((m) => ({ authorName: m.authorName, text: m.text, iso: m.iso }));

  return {
    channel: ch,
    parent,
    stats,
    samples,
    recentInCh,
  };
}

export function membersWithRole(roleQuery) {
  const roles = loadGuildRoles().roles || [];
  const members = loadGuildMembers().members || [];
  const q = String(roleQuery || "").toLowerCase().trim();
  const idMatch = q.match(/\b(\d{17,20})\b/);
  const role =
    (idMatch && roles.find((r) => r.id === idMatch[1])) ||
    roles.find((r) => r.name?.toLowerCase() === q || r.name?.toLowerCase().includes(q));
  if (!role) return null;

  const holders = members
    .filter((m) => (m.roles || []).includes(role.id))
    .map((m) => ({
      id: m.id,
      name: m.displayName || m.username,
      username: m.username,
      bot: m.bot,
    }));

  return { role, holders };
}

export function serverSituationBrief() {
  const index = loadMemoryIndex();
  const analysis = loadAnalysis() || rebuildAnalysisIndex();
  const topics = loadHotTopics().slice(0, 6);
  const recent = gatherRecentChatContext(5);
  const top = analysis.topSpeakers?.slice(0, 3) || [];
  const busy = analysis.channels?.slice(0, 3) || [];

  return {
    index,
    topics,
    recent,
    topSpeakers: top,
    busyChannels: busy,
    phrases: analysis.phrases?.slice(0, 5) || [],
    humanMessages: analysis.humanMessages || 0,
  };
}

export function resolveAnyEntity(query) {
  const brief = getChannelBrief(query);
  if (brief) return { kind: "channel", brief };

  const rolePack = membersWithRole(query);
  if (rolePack) return { kind: "role", ...rolePack };

  const speaker = getSpeakerProfile(query);
  if (speaker) return { kind: "member", profile: speaker };

  return null;
}
