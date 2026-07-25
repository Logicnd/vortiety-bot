/**
 * Keyword watchlist — alert owners when chat hits watched terms.
 */
import { readJsonFile, writeJsonFile } from "./persist.js";
import { getProtectedOwnerIds } from "../constants.js";
import { logger } from "../../../utils/logger.js";
import { ch } from "./mentions.js";

const FILE = "watchlist.json";
const COOLDOWN_MS = 90_000;
const lastHit = new Map();

function load() {
  return readJsonFile(FILE, { terms: [] });
}

function save(data) {
  writeJsonFile(FILE, data);
}

export function listWatchTerms() {
  return load().terms || [];
}

export function addWatchTerm(term, by = null) {
  const t = String(term || "").trim().toLowerCase().slice(0, 48);
  if (t.length < 3) return null;
  const data = load();
  if ((data.terms || []).some((x) => x.term === t)) return { exists: true, term: t };
  data.terms = [{ term: t, by, at: new Date().toISOString() }, ...(data.terms || [])].slice(0, 40);
  save(data);
  return { exists: false, term: t };
}

export function removeWatchTerm(term) {
  const t = String(term || "").trim().toLowerCase();
  const data = load();
  const before = data.terms?.length || 0;
  data.terms = (data.terms || []).filter((x) => x.term !== t && !x.term.includes(t));
  save(data);
  return before - (data.terms?.length || 0);
}

/**
 * Scan a message against watches — DM owners on hit.
 */
export async function tryWatchlistScan(message) {
  if (!message.guild || message.author.bot) return false;
  const terms = listWatchTerms();
  if (!terms.length) return false;

  const content = String(message.content || "").toLowerCase();
  if (!content) return false;

  const hit = terms.find((t) => content.includes(t.term));
  if (!hit) return false;

  const key = `${hit.term}:${message.channelId}`;
  if (Date.now() - (lastHit.get(key) || 0) < COOLDOWN_MS) return false;
  lastHit.set(key, Date.now());

  const where = ch(message.channelId) || `#${message.channel?.name || "chat"}`;
  const snippet = String(message.content).slice(0, 160);
  const body = `👁 watch hit **${hit.term}** in ${where}\n**${message.member?.displayName || message.author.username}**: ${snippet}\n${message.url || ""}`;

  for (const ownerId of getProtectedOwnerIds()) {
    try {
      const user = await message.client.users.fetch(ownerId);
      await user.send({ content: body.slice(0, 1900) }).catch(() => null);
    } catch (error) {
      logger.warn("watchlist dm failed", error?.message || error);
    }
  }
  return true;
}
