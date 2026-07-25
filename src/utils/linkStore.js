import fs from "fs";
import crypto from "crypto";
import path from "path";
import { fileURLToPath } from "url";
import { cloudStartDiscordLink } from "./cloudDiscordApi.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const storeFile = path.join(__dirname, "../../data/link-codes.json");

const CODE_TTL_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

const emptyStore = () => ({
  sequence: 0,
  activeCodes: {},
  retiredCodes: {},
  pendingSessions: {},
});

function loadStore() {
  try {
    if (fs.existsSync(storeFile)) {
      return { ...emptyStore(), ...JSON.parse(fs.readFileSync(storeFile, "utf-8")) };
    }
  } catch {
    // Fall through to a fresh store.
  }
  return emptyStore();
}

function saveStore(store) {
  const dir = path.dirname(storeFile);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(storeFile, JSON.stringify(store, null, 2));
}

function generateTokenId() {
  return crypto.randomBytes(16).toString("hex");
}

function generateSessionRef() {
  return crypto.randomBytes(3).toString("hex").toUpperCase();
}

function generateCode() {
  let raw = "";
  for (let i = 0; i < 8; i += 1) {
    raw += CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)];
  }
  return {
    formatted: `${raw.slice(0, 4)}-${raw.slice(4)}`,
    normalized: raw,
  };
}

export function normalizeLinkCode(code) {
  return String(code || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 8);
}

function formatCode(normalized) {
  if (normalized.length !== 8) return normalized;
  return `${normalized.slice(0, 4)}-${normalized.slice(4)}`;
}

function purgeExpired(store, now = Date.now()) {
  for (const [normalized, entry] of Object.entries(store.activeCodes || {})) {
    if (!entry?.expiresAt || entry.expiresAt <= now) {
      delete store.activeCodes[normalized];
      if (entry?.tokenId) {
        delete store.pendingSessions[entry.tokenId];
      }
    }
  }
}

function retireCodesForDiscordUser(store, discordUserId, now = Date.now()) {
  for (const [normalized, entry] of Object.entries(store.activeCodes || {})) {
    if (entry.discordUserId !== discordUserId) continue;
    delete store.activeCodes[normalized];
    if (entry.tokenId) {
      store.retiredCodes[normalized] = {
        retiredAt: now,
        tokenId: entry.tokenId,
        discordUserId,
      };
      delete store.pendingSessions[entry.tokenId];
    }
  }
}

export async function startDiscordLink(discordUserId, discordTag = null) {
  try {
    return await cloudStartDiscordLink(discordUserId, discordTag);
  } catch {
    return startDiscordLinkLocal(discordUserId, discordTag);
  }
}

function startDiscordLinkLocal(discordUserId, discordTag = null) {
  const store = loadStore();
  const now = Date.now();
  purgeExpired(store, now);
  retireCodesForDiscordUser(store, discordUserId, now);

  const { formatted, normalized } = generateCode();
  const tokenId = generateTokenId();
  const expiresAt = now + CODE_TTL_MS;
  store.sequence = Number(store.sequence || 0) + 1;

  const pending = {
    discordUserId,
    discordTag: discordTag || null,
    verifyCode: formatted,
    verifyCodeNormalized: normalized,
    sessionRef: generateSessionRef(),
    generationId: store.sequence,
    issuedAt: now,
    expiresAt,
    completed: false,
    profile: null,
    failedAttempts: 0,
    locked: false,
    createdAt: now,
  };

  store.activeCodes[normalized] = {
    tokenId,
    discordUserId,
    expiresAt,
    sessionRef: pending.sessionRef,
    generationId: store.sequence,
    issuedAt: now,
  };
  store.pendingSessions[tokenId] = pending;
  saveStore(store);

  return {
    code: formatted,
    expiresAt,
    expiresInMinutes: Math.round(CODE_TTL_MS / 60000),
  };
}

export function completeDiscordLink(code) {
  const normalized = normalizeLinkCode(code);
  if (normalized.length !== 8) {
    return { ok: false, error: "Invalid link code format." };
  }

  const store = loadStore();
  const now = Date.now();
  purgeExpired(store, now);

  const active = store.activeCodes?.[normalized];
  if (!active) {
    return { ok: false, error: "Link code not found or expired. Run /link again in Discord." };
  }

  const pending = store.pendingSessions?.[active.tokenId];
  if (!pending || pending.locked) {
    return { ok: false, error: "This link code is locked. Run /link again in Discord." };
  }

  if (pending.expiresAt <= now) {
    delete store.activeCodes[normalized];
    delete store.pendingSessions[active.tokenId];
    saveStore(store);
    return { ok: false, error: "Link code expired. Run /link again in Discord." };
  }

  pending.completed = true;
  pending.completedAt = now;
  delete store.activeCodes[normalized];
  store.retiredCodes[normalized] = {
    retiredAt: now,
    tokenId: active.tokenId,
    discordUserId: pending.discordUserId,
    completed: true,
  };
  delete store.pendingSessions[active.tokenId];
  saveStore(store);

  return {
    ok: true,
    discordUserId: pending.discordUserId,
    discordTag: pending.discordTag,
  };
}

export function recordFailedLinkAttempt(code) {
  const normalized = normalizeLinkCode(code);
  const store = loadStore();
  const active = store.activeCodes?.[normalized];
  if (!active) return;

  const pending = store.pendingSessions?.[active.tokenId];
  if (!pending) return;

  pending.failedAttempts = Number(pending.failedAttempts || 0) + 1;
  if (pending.failedAttempts >= MAX_ATTEMPTS) {
    pending.locked = true;
  }
  saveStore(store);
}

export function formatLinkCode(code) {
  return formatCode(normalizeLinkCode(code));
}
