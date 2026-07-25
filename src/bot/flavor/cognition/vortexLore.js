/**
 * VORTEX category memory — ·devlog ·progress ·announcements
 * Frozen category 1517286604052365392 — scraped for natural chit-chat fuel.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync, mkdirSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { FROZEN_CATEGORY_ID, KNOWN_CHANNELS } from "../../lib/guild-snapshot.js";
import { pickFlavor } from "../../utils/flair.js";
import { loreAsSpeech, topicFromSnippet } from "./paraphrase.js";
import { ch } from "./mentions.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const MEMORY_ROOT = join(__dirname, "..", "..", "..", "..", "data", "temp", "memory");
const LORE_PATH = join(MEMORY_ROOT, "topics", "vortex-lore.json");

export const VORTEX_CHANNEL_IDS = [
  KNOWN_CHANNELS["devlog-vortex"],
  KNOWN_CHANNELS["progress-vortex"],
  KNOWN_CHANNELS["announcements-vortex"],
];

export { FROZEN_CATEGORY_ID };

function readJson(path, fallback = null) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return fallback;
  }
}

function cleanName(name) {
  return String(name || "")
    .replace(/^[^a-zA-Z0-9]+/, "")
    .trim() || "channel";
}

function snippetFrom(m) {
  const text = String(m.content || "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (text.length < 12) return null;
  if (text.length > 140) return `${text.slice(0, 137)}…`;
  return text;
}

/** Build lore pack from chat dump folders after a scan. */
export function rebuildVortexLore() {
  const chatsDir = join(MEMORY_ROOT, "chats");
  const byChannel = {
    devlog: [],
    progress: [],
    announcements: [],
  };

  const idToKey = {
    [KNOWN_CHANNELS["devlog-vortex"]]: "devlog",
    [KNOWN_CHANNELS["progress-vortex"]]: "progress",
    [KNOWN_CHANNELS["announcements-vortex"]]: "announcements",
  };

  if (existsSync(chatsDir)) {
    for (const folder of readdirSync(chatsDir, { withFileTypes: true })) {
      if (!folder.isDirectory()) continue;
      const meta = readJson(join(chatsDir, folder.name, "meta.json"), {}) || {};
      const channelId = meta.channelId || folder.name.split("_")[0];
      const key = idToKey[channelId];
      if (!key) continue;

      const rows = readJson(join(chatsDir, folder.name, "messages.json"), []) || [];
      for (const m of rows) {
        if (m.isBot && !/announce|update|progress|devlog/i.test(m.content || "")) {
          /* keep bot posts in vortex channels — those ARE the lore */
        }
        const snip = snippetFrom(m);
        if (!snip) continue;
        byChannel[key].push({
          text: snip,
          authorName: m.authorName || "staff",
          iso: m.iso,
          channelId,
          channelName: cleanName(meta.channelName),
        });
      }
      // keep newest
      byChannel[key] = byChannel[key].slice(-40);
    }
  }

  const lore = {
    rebuiltAt: new Date().toISOString(),
    categoryId: FROZEN_CATEGORY_ID,
    channels: {
      devlog: KNOWN_CHANNELS["devlog-vortex"],
      progress: KNOWN_CHANNELS["progress-vortex"],
      announcements: KNOWN_CHANNELS["announcements-vortex"],
    },
    ...byChannel,
    headlines: [
      ...byChannel.announcements.slice(-8),
      ...byChannel.progress.slice(-6),
      ...byChannel.devlog.slice(-6),
    ]
      .sort((a, b) => String(b.iso || "").localeCompare(String(a.iso || "")))
      .slice(0, 16),
  };

  mkdirSync(dirname(LORE_PATH), { recursive: true });
  writeFileSync(LORE_PATH, `${JSON.stringify(lore, null, 2)}\n`, "utf8");
  return lore;
}

export function loadVortexLore() {
  return readJson(LORE_PATH, null);
}

/** Natural one-liner from VORTEX posts — for chit-chat, not dashboards. */
export function pickVortexChitchat() {
  const lore = loadVortexLore();
  if (!lore?.headlines?.length) return null;

  const hit = pickFlavor(lore.headlines);
  if (!hit?.text) return null;

  const where = hit.channelId ? ch(hit.channelId) : hit.channelName || "vortex";
  return loreAsSpeech(where, hit.text);
}

export function answerAboutVortex(query = "") {
  const lore = loadVortexLore();
  const q = String(query || "").toLowerCase();

  const dev = ch(KNOWN_CHANNELS["devlog-vortex"]);
  const prog = ch(KNOWN_CHANNELS["progress-vortex"]);
  const ann = ch(KNOWN_CHANNELS["announcements-vortex"]);

  if (!lore || (!lore.devlog.length && !lore.progress.length && !lore.announcements.length)) {
    const tips = [dev, prog, ann].filter(Boolean).join(" ");
    return pickFlavor([
      tips ? `vortex side's quiet in my notes — check ${tips}` : `vortex side's quiet in my notes rn`,
      ann ? `dumps are thin. real stuff lives in ${ann}` : `dumps are thin — check the vortex category`,
    ]);
  }

  const pool = [];
  if (/announce|update|patch|release|soon/i.test(q)) pool.push(...lore.announcements);
  if (/progress|wip|working|build/i.test(q)) pool.push(...lore.progress);
  if (/devlog|dev |code|ship/i.test(q)) pool.push(...lore.devlog);
  if (!pool.length) {
    pool.push(...lore.headlines, ...lore.announcements, ...lore.progress, ...lore.devlog);
  }

  const picks = pool.slice(-5).reverse();
  if (!picks.length) {
    return `nothing juicy yet — poke ${ann}`;
  }

  const main = picks[0];
  const where = main.channelId ? ch(main.channelId) : main.channelName;
  const mainLine = loreAsSpeech(where, main.text);
  const extra = picks[1]
    ? ` also ${loreAsSpeech(
        picks[1].channelId ? ch(picks[1].channelId) : picks[1].channelName,
        picks[1].text,
      )}`
    : "";

  return pickFlavor([
    mainLine + (extra ? `.${extra}` : ""),
    `yeah — ${mainLine}`,
    `been reading ${where}. ${topicFromSnippet(main.text)}`,
  ]);
}

export function hasVortexLore() {
  const lore = loadVortexLore();
  return Boolean(lore?.headlines?.length);
}
