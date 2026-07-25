import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, "../../data");
const WARNS_FILE = path.join(DATA_DIR, "warnings.json");

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function loadAll() {
  ensureDataDir();
  if (!fs.existsSync(WARNS_FILE)) return {};

  try {
    return JSON.parse(fs.readFileSync(WARNS_FILE, "utf-8"));
  } catch {
    return {};
  }
}

function saveAll(data) {
  ensureDataDir();
  fs.writeFileSync(WARNS_FILE, JSON.stringify(data, null, 2));
}

function guildBucket(all, guildId) {
  if (!all[guildId]) all[guildId] = {};
  return all[guildId];
}

export function getWarnings(guildId, userId) {
  const all = loadAll();
  return [...(all[guildId]?.[userId] ?? [])].sort(
    (a, b) => new Date(b.at).getTime() - new Date(a.at).getTime(),
  );
}

export function addWarning(guildId, userId, { reason, moderatorId }) {
  const all = loadAll();
  const bucket = guildBucket(all, guildId);
  const list = bucket[userId] ?? [];
  const nextId = list.reduce((max, row) => Math.max(max, Number(row.id) || 0), 0) + 1;

  const entry = {
    id: nextId,
    reason: String(reason || "No reason provided").slice(0, 512),
    moderatorId: String(moderatorId),
    at: new Date().toISOString(),
  };

  bucket[userId] = [entry, ...list];
  saveAll(all);
  return entry;
}

export function removeWarning(guildId, userId, warnId) {
  const all = loadAll();
  const list = all[guildId]?.[userId] ?? [];
  const filtered = list.filter((row) => Number(row.id) !== Number(warnId));

  if (filtered.length === list.length) {
    return null;
  }

  guildBucket(all, guildId)[userId] = filtered;
  if (!filtered.length) {
    delete all[guildId][userId];
  }
  saveAll(all);
  return filtered;
}

export function clearWarnings(guildId, userId) {
  const all = loadAll();
  const count = all[guildId]?.[userId]?.length ?? 0;
  if (!count) return 0;

  delete all[guildId][userId];
  if (all[guildId] && !Object.keys(all[guildId]).length) {
    delete all[guildId];
  }
  saveAll(all);
  return count;
}

export function countWarnings(guildId, userId) {
  return getWarnings(guildId, userId).length;
}
