/**
 * Long-term flavor memory — survives restarts.
 * User dossiers, quirk history, convo threads, server lore. No AI.
 */
import { createPersistentStore } from "./persistentStore.js";
import { describeRule } from "../speechQuirks/core/registry.js";

const store = createPersistentStore(
  "flavor-memory.json",
  {
    users: {},
    server: {
      bootCount: 0,
      totalMessages: 0,
      lastBoot: null,
      hotTopics: [],
      memorableLines: [],
    },
  },
  { debounceMs: 3500 },
);

const DAY = 86_400_000;
const MAX_MEMORABLE = 40;
const MAX_QUIRK_HISTORY = 12;
const MAX_USER_WORDS = 16;

function emptyUser() {
  return {
    displayName: "",
    messageCount: 0,
    pingAttempts: 0,
    pingWindowStart: Date.now(),
    linkAsks: 0,
    welcomed: false,
    lastTrigger: "",
    lastLine: "",
    recentLines: [],
    lastBotConvoAt: 0,
    lastSeen: 0,
    returnVisits: 0,
    quirkCount: 0,
    quirkHistory: [],
    topWords: {},
    lastSnippet: "",
    botReplyCount: 0,
  };
}

function userRow(userId) {
  const data = store.load();
  if (!data.users[userId]) data.users[userId] = emptyUser();
  return data.users[userId];
}

function bumpWords(u, content) {
  const words = String(content || "")
    .toLowerCase()
    .replace(/[^\w\s']/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 3);
  for (const w of words) {
    u.topWords[w] = (u.topWords[w] || 0) + 1;
  }
  const entries = Object.entries(u.topWords).sort((a, b) => b[1] - a[1]);
  u.topWords = Object.fromEntries(entries.slice(0, MAX_USER_WORDS));
}

export function bootFlavorMemory() {
  return store.mutate((data) => {
    data.server.bootCount = (data.server.bootCount || 0) + 1;
    data.server.lastBoot = new Date().toISOString();
  });
}

export function getMemoryStats() {
  const data = store.load();
  return {
    users: Object.keys(data.users || {}).length,
    bootCount: data.server.bootCount,
    totalMessages: data.server.totalMessages,
    memorable: (data.server.memorableLines || []).length,
    lastBoot: data.server.lastBoot,
  };
}

export function noteMessage(userId, meta = {}) {
  store.mutate((data) => {
    data.server.totalMessages = (data.server.totalMessages || 0) + 1;
    const u = data.users[userId] || emptyUser();
    data.users[userId] = u;

    const wasAway = u.lastSeen && Date.now() - u.lastSeen > DAY;
    if (wasAway && u.messageCount > 0) u.returnVisits = (u.returnVisits || 0) + 1;

    u.messageCount += 1;
    u.lastSeen = Date.now();
    if (meta.displayName) u.displayName = meta.displayName;
    if (meta.content) {
      u.lastSnippet = String(meta.content).slice(0, 120);
      bumpWords(u, meta.content);
    }
  });
}

export function noteMasterActivity(userId) {
  store.mutate((data) => {
    if (!data.server.masterSeen) data.server.masterSeen = {};
    data.server.masterSeen[userId] = Date.now();
  });
}

export function bothMastersRecentlyActive(withinMs = 600_000) {
  const seen = store.load().server.masterSeen || {};
  const now = Date.now();
  return Object.values(seen).filter((t) => now - t < withinMs).length >= 2;
}

export function recordOwnerPing(userId) {
  let attempts = 0;
  store.mutate((data) => {
    const u = data.users[userId] || emptyUser();
    data.users[userId] = u;
    if (Date.now() - u.pingWindowStart > DAY) {
      u.pingAttempts = 0;
      u.pingWindowStart = Date.now();
    }
    u.pingAttempts += 1;
    attempts = u.pingAttempts;
  });
  return attempts;
}

export function getPingAttempts(userId) {
  const u = store.load().users[userId];
  if (!u || Date.now() - u.pingWindowStart > DAY) return 0;
  return u.pingAttempts;
}

export function noteLinkAsk(userId) {
  let count = 0;
  store.mutate((data) => {
    const u = data.users[userId] || emptyUser();
    u.linkAsks += 1;
    data.users[userId] = u;
    count = u.linkAsks;
  });
  return count;
}

export function shouldWelcomeOnce(userId) {
  const data = store.load();
  const u = data.users[userId];
  if (!u || u.welcomed || u.messageCount > 3) return false;
  if (u.messageCount >= 2) {
    store.mutate((d) => {
      d.users[userId].welcomed = true;
    });
    return true;
  }
  return false;
}

/** Collapse filler so "hey X lol" ≈ "ok hey X" for anti-repeat. */
function lineFingerprint(line) {
  return String(line || "")
    .toLowerCase()
    .replace(/\{(?:owner|name)\}/g, "~")
    .replace(/<@!?\d{17,20}>/g, "~")
    .replace(/\b(lol|lmao|tbh|fr|rn|pls|please|ngl|ikr|idk)\b/g, " ")
    .replace(/^\s*(ok|okay|yeah|yea|bro|hey|look|yo|so|like)\b[\s,]*/g, "")
    .replace(/[^\w\s~]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

export function pickNonRepeat(userId, pool, pickFn) {
  if (!pool?.length) return "";
  const u = userRow(userId);
  const recent = Array.isArray(u.recentLines) ? u.recentLines : [];
  const recentFp = new Set(recent.map(lineFingerprint));
  if (u.lastLine) recentFp.add(lineFingerprint(u.lastLine));

  const fresh = pool.filter((line) => !recentFp.has(lineFingerprint(line)));
  const source = fresh.length ? fresh : pool;

  let line = pickFn(source);
  let tries = 0;
  while (recentFp.has(lineFingerprint(line)) && tries < 8) {
    line = pickFn(source);
    tries += 1;
  }

  store.mutate((data) => {
    const row = data.users[userId] || emptyUser();
    row.lastLine = line;
    const next = [...(Array.isArray(row.recentLines) ? row.recentLines : []), line];
    row.recentLines = next.slice(-12);
    data.users[userId] = row;
  });
  return line;
}

export function setLastTrigger(userId, trigger) {
  store.mutate((data) => {
    const u = data.users[userId] || emptyUser();
    u.lastTrigger = trigger;
    data.users[userId] = u;
  });
}

export function noteBotConvo(userId) {
  store.mutate((data) => {
    const u = data.users[userId] || emptyUser();
    u.lastBotConvoAt = Date.now();
    u.botReplyCount = (u.botReplyCount || 0) + 1;
    data.users[userId] = u;
  });
}

export function isInBotConvo(userId, withinMs = 420_000) {
  const u = store.load().users[userId];
  if (!u?.lastBotConvoAt) return false;
  return Date.now() - u.lastBotConvoAt < withinMs;
}

/** Persisted convo — still counts after restart if recent enough. */
export function isReturningConvo(userId, withinMs = 86_400_000) {
  const u = store.load().users[userId];
  if (!u?.lastBotConvoAt) return false;
  return Date.now() - u.lastBotConvoAt < withinMs;
}

export function recordQuirkRequest(userId, displayName, rules) {
  store.mutate((data) => {
    const u = data.users[userId] || emptyUser();
    u.displayName = displayName || u.displayName;
    u.quirkCount = (u.quirkCount || 0) + 1;
    const summary = rules.map((r) => describeRule(r)).join("; ").slice(0, 200);
    u.quirkHistory = [
      { at: new Date().toISOString(), summary, count: rules.length },
      ...(u.quirkHistory || []),
    ].slice(0, MAX_QUIRK_HISTORY);
    data.users[userId] = u;
  });
}

export function getUserDossier(userId) {
  const u = store.load().users[userId];
  if (!u) return null;
  const topWords = Object.entries(u.topWords || {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([w]) => w);
  return {
    displayName: u.displayName,
    messageCount: u.messageCount,
    returnVisits: u.returnVisits || 0,
    quirkCount: u.quirkCount || 0,
    lastQuirk: u.quirkHistory?.[0] || null,
    topWords,
    lastSnippet: u.lastSnippet,
    botReplyCount: u.botReplyCount || 0,
    lastBotConvoAt: u.lastBotConvoAt,
  };
}

export function pushMemorableLine(line, authorName = "") {
  const snippet = String(line || "").slice(0, 100);
  if (snippet.length < 8) return;
  store.mutate((data) => {
    data.server.memorableLines = [
      { at: new Date().toISOString(), text: snippet, author: authorName },
      ...(data.server.memorableLines || []),
    ].slice(0, MAX_MEMORABLE);
  });
}

export function pickMemorableCallback() {
  const lines = store.load().server.memorableLines || [];
  if (!lines.length) return null;
  return lines[Math.floor(Math.random() * Math.min(lines.length, 8))];
}

export function setServerHotTopics(topics) {
  if (!topics?.length) return;
  store.mutate((data) => {
    data.server.hotTopics = topics.slice(0, 8);
  });
}

export function getServerHotTopics() {
  return store.load().server.hotTopics || [];
}

export function pruneMemory() {
  store.mutate((data) => {
    const users = data.users || {};
    if (Object.keys(users).length <= 600) return;
    const cutoff = Date.now() - DAY * 14;
    for (const [id, u] of Object.entries(users)) {
      if ((u.lastSeen || 0) < cutoff) delete users[id];
    }
  });
}

export function flushMemory() {
  store.flush();
}

export function resetFlavorMemoryStore() {
  const fresh = {
    users: {},
    server: {
      bootCount: 0,
      totalMessages: 0,
      lastBoot: null,
      hotTopics: [],
      memorableLines: [],
    },
  };
  store.set(fresh);
  store.flush();
}
