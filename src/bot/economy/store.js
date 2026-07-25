/**
 * File-backed Discord-native VP ledger (local to Vortality — not Vortex07-API).
 * data/economy/wallets/{discordId}.json
 * data/economy/maps.json          playvortexId → discordId
 * data/economy/binds.json         CODE → { discordId, expiresAt }
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { ECONOMY_CATALOG, getCatalogItem } from "./catalog.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..", "..", "..", "data", "economy");
const WALLETS = join(ROOT, "wallets");
const MAPS = join(ROOT, "maps.json");
const BINDS = join(ROOT, "binds.json");

function ensure() {
  mkdirSync(WALLETS, { recursive: true });
}

function readJson(path, fallback) {
  try {
    if (!existsSync(path)) return fallback;
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return fallback;
  }
}

function writeJson(path, data) {
  ensure();
  writeFileSync(path, `${JSON.stringify(data, null, 2)}\n`, "utf8");
}

function emptyWallet(discordId) {
  return {
    discordId: String(discordId),
    bal: 0,
    streak: 0,
    lastDaily: null,
    lastWeekly: null,
    totalEarned: 0,
    owned: [],
    equipped: {},
    playvortexId: null,
    updatedAt: new Date().toISOString(),
  };
}

function utcDayKey(d = new Date()) {
  return d.toISOString().slice(0, 10);
}

function utcWeekKey(d = new Date()) {
  const date = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((date - yearStart) / 86400000 + 1) / 7);
  return `${date.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

function nextUtcMidnightMs(from = new Date()) {
  const n = new Date(from);
  n.setUTCHours(24, 0, 0, 0);
  return n.getTime();
}

function nextUtcWeekMs(from = new Date()) {
  const day = from.getUTCDay() || 7;
  const daysUntilMon = day === 1 ? 7 : 8 - day;
  const n = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()));
  n.setUTCDate(n.getUTCDate() + daysUntilMon);
  return n.getTime();
}

function dailyReward(streak) {
  const s = Math.max(1, Number(streak) || 1);
  return Math.min(30, 10 + 5 * (s - 1));
}

function loadWallet(discordId) {
  ensure();
  const path = join(WALLETS, `${discordId}.json`);
  const w = readJson(path, null);
  if (!w) return emptyWallet(discordId);
  return {
    ...emptyWallet(discordId),
    ...w,
    discordId: String(discordId),
    owned: Array.isArray(w.owned) ? w.owned : [],
    equipped: w.equipped && typeof w.equipped === "object" ? w.equipped : {},
  };
}

function saveWallet(wallet) {
  ensure();
  wallet.updatedAt = new Date().toISOString();
  writeJson(join(WALLETS, `${wallet.discordId}.json`), wallet);
  return wallet;
}

function cosmeticsFromWallet(wallet) {
  const out = {};
  for (const [slot, id] of Object.entries(wallet.equipped || {})) {
    const item = getCatalogItem(id);
    if (item) out[slot] = { id: item.id, name: item.name, frameClass: item.frameClass || null };
  }
  return out;
}

function publicWallet(wallet) {
  const day = utcDayKey();
  const week = utcWeekKey();
  return {
    ok: true,
    discordId: wallet.discordId,
    balance: wallet.bal,
    streak: wallet.streak,
    totalEarned: wallet.totalEarned,
    owned: wallet.owned,
    equipped: wallet.equipped,
    cosmetics: cosmeticsFromWallet(wallet),
    playvortexId: wallet.playvortexId || null,
    canClaimDaily: wallet.lastDaily !== day,
    earn: {
      canClaimWeekly: wallet.lastWeekly !== week,
      nextDailyReward: dailyReward(
        wallet.lastDaily === day ? wallet.streak : Math.max(1, (wallet.streak || 0) + 1),
      ),
    },
    nextClaimAt: wallet.lastDaily === day ? nextUtcMidnightMs() : null,
    nextWeeklyAt: wallet.lastWeekly === week ? nextUtcWeekMs() : null,
    catalog: ECONOMY_CATALOG,
  };
}

export function getWallet(discordId, { grantVortality = false } = {}) {
  let wallet = loadWallet(discordId);
  if (grantVortality && !wallet.owned.includes("vortality")) {
    wallet.owned = [...wallet.owned, "vortality"];
    saveWallet(wallet);
  }
  return publicWallet(wallet);
}

export function claimDaily(discordId, { grantVortality = true } = {}) {
  let wallet = loadWallet(discordId);
  if (grantVortality && !wallet.owned.includes("vortality")) {
    wallet.owned = [...wallet.owned, "vortality"];
  }

  const day = utcDayKey();
  if (wallet.lastDaily === day) {
    return {
      ok: false,
      error: "already-claimed",
      balance: wallet.bal,
      streak: wallet.streak,
      nextClaimAt: nextUtcMidnightMs(),
    };
  }

  const yesterday = utcDayKey(new Date(Date.now() - 86400000));
  const streak = wallet.lastDaily === yesterday ? (wallet.streak || 0) + 1 : 1;
  const reward = dailyReward(streak);

  wallet.streak = streak;
  wallet.lastDaily = day;
  wallet.bal += reward;
  wallet.totalEarned += reward;
  saveWallet(wallet);

  return {
    ok: true,
    reward,
    streakBonus: streak > 1 ? Math.min(20, 5 * (streak - 1)) : 0,
    balance: wallet.bal,
    streak: wallet.streak,
    nextDailyReward: dailyReward(streak + 1),
    nextClaimAt: nextUtcMidnightMs(),
  };
}

export function claimWeekly(discordId, { grantVortality = true } = {}) {
  let wallet = loadWallet(discordId);
  if (grantVortality && !wallet.owned.includes("vortality")) {
    wallet.owned = [...wallet.owned, "vortality"];
  }

  const week = utcWeekKey();
  if (wallet.lastWeekly === week) {
    return {
      ok: false,
      error: "already-claimed",
      balance: wallet.bal,
      nextWeeklyAt: nextUtcWeekMs(),
    };
  }

  const reward = 25;
  wallet.lastWeekly = week;
  wallet.bal += reward;
  wallet.totalEarned += reward;
  saveWallet(wallet);

  return { ok: true, reward, balance: wallet.bal, nextWeeklyAt: nextUtcWeekMs() };
}

export function buyItem(discordId, itemId, { haveRep = 0 } = {}) {
  const item = getCatalogItem(itemId);
  if (!item) return { ok: false, error: "unknown-item" };
  if (item.grantOnly) return { ok: false, error: "grant-only" };

  let wallet = loadWallet(discordId);
  if (wallet.owned.includes(item.id)) return { ok: false, error: "already-owned" };

  const needRep = Number(item.requireRep) || 0;
  if (needRep > 0 && Number(haveRep) < needRep) {
    return { ok: false, error: "insufficient-rep", requireRep: needRep, haveRep: Number(haveRep) || 0 };
  }

  const cost = Number(item.cost) || 0;
  if (wallet.bal < cost) return { ok: false, error: "insufficient-balance" };

  wallet.bal -= cost;
  wallet.owned = [...wallet.owned, item.id];
  saveWallet(wallet);
  return { ok: true, spent: cost, balance: wallet.bal, itemId: item.id };
}

export function equipItem(discordId, itemId) {
  const item = getCatalogItem(itemId);
  if (!item) return { ok: false, error: "unknown-item" };

  let wallet = loadWallet(discordId);
  if (!wallet.owned.includes(item.id)) return { ok: false, error: "not-owned" };

  wallet.equipped = { ...wallet.equipped, [item.slot]: item.id };
  saveWallet(wallet);
  return {
    ok: true,
    slot: item.slot,
    itemId: item.id,
    cosmetics: cosmeticsFromWallet(wallet),
    balance: wallet.bal,
  };
}

function makeBindCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 8; i += 1) out += alphabet[Math.floor(Math.random() * alphabet.length)];
  return out;
}

export function startBind(discordId) {
  ensure();
  const binds = readJson(BINDS, {});
  const now = Date.now();
  for (const [k, v] of Object.entries(binds)) {
    if (!v?.expiresAt || v.expiresAt < now) delete binds[k];
  }
  const code = makeBindCode();
  const ttlSec = 15 * 60;
  binds[code] = { discordId: String(discordId), expiresAt: now + ttlSec * 1000 };
  writeJson(BINDS, binds);
  return { ok: true, code, expiresInSec: ttlSec };
}

export function completeBind(playvortexId, code) {
  const cleaned = String(code || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  if (cleaned.length < 6) return { ok: false, error: "bad-code" };

  const binds = readJson(BINDS, {});
  const row = binds[cleaned];
  if (!row || row.expiresAt < Date.now()) {
    delete binds[cleaned];
    writeJson(BINDS, binds);
    return { ok: false, error: "invalid-or-expired" };
  }

  const discordId = String(row.discordId);
  delete binds[cleaned];
  writeJson(BINDS, binds);

  const maps = readJson(MAPS, {});
  maps[String(playvortexId)] = discordId;
  writeJson(MAPS, maps);

  let wallet = loadWallet(discordId);
  wallet.playvortexId = Number(playvortexId);
  if (!wallet.owned.includes("vortality")) wallet.owned = [...wallet.owned, "vortality"];
  saveWallet(wallet);

  return { ok: true, discordId, playvortexId: Number(playvortexId), balance: wallet.bal };
}

export function resolveDiscordId(playvortexId) {
  const maps = readJson(MAPS, {});
  return maps[String(playvortexId)] || null;
}

export function getMeByPlayvortex(playvortexId) {
  const discordId = resolveDiscordId(playvortexId);
  if (!discordId) return { ok: true, bound: false, playvortexId: Number(playvortexId) };
  return { ok: true, bound: true, playvortexId: Number(playvortexId), ...getWallet(discordId) };
}

export function claimDailyByPlayvortex(playvortexId) {
  const discordId = resolveDiscordId(playvortexId);
  if (!discordId) return { ok: false, error: "not-bound" };
  return claimDaily(discordId);
}

export { ECONOMY_CATALOG };
