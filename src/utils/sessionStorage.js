import fs from "fs";
import crypto from "crypto";
import path from "path";
import { fileURLToPath } from "url";
import {
  decryptSession,
  encryptSession,
  isValidSessionCookie,
  normalizeSessionCookie,
} from "./sessionCookie.js";
import { cloudFetchSessionBundle } from "./cloudDiscordApi.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, "../../data");
const SESSIONS_FILE = path.join(DATA_DIR, "sessions.json");

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function loadSessions() {
  ensureDataDir();

  if (!fs.existsSync(SESSIONS_FILE)) {
    return {};
  }

  try {
    return JSON.parse(fs.readFileSync(SESSIONS_FILE, "utf-8"));
  } catch {
    return {};
  }
}

function saveSessions(sessions) {
  ensureDataDir();
  fs.writeFileSync(SESSIONS_FILE, JSON.stringify(sessions, null, 2));
}

/** Pull the latest linked account + session from the public Vortex07 API. */
export async function hydrateUserFromCloud(discordUserId) {
  try {
    const bundle = await cloudFetchSessionBundle(discordUserId);
    if (!bundle?.linked && !bundle?.session?.session) {
      return false;
    }

    const sessions = loadSessions();
    const existing = sessions[discordUserId] || {};

    if (bundle.linked) {
      sessions[discordUserId] = {
        ...existing,
        vortexUserId: bundle.linked.vortexUserId ?? existing.vortexUserId ?? null,
        username: bundle.linked.username ?? existing.username ?? null,
        createdAt: bundle.linked.createdAt ?? existing.createdAt ?? new Date().toISOString(),
        lastUsed: bundle.linked.lastUsed ?? existing.lastUsed ?? null,
      };
    }

    if (bundle.session?.session) {
      sessions[discordUserId] = {
        ...sessions[discordUserId],
        ...existing,
        session: encryptSession(bundle.session.session),
        vortexUserId: bundle.session.vortexUserId ?? sessions[discordUserId]?.vortexUserId ?? null,
        username: bundle.session.username ?? sessions[discordUserId]?.username ?? null,
        lastUsed: bundle.session.lastUsed ?? new Date().toISOString(),
      };
    }

    saveSessions(sessions);
    return true;
  } catch {
    return false;
  }
}

function generateRefreshToken() {
  return crypto.randomBytes(32).toString("hex");
}

function linkedMeta(row) {
  if (!row) return null;
  if (!row.username && row.vortexUserId == null) return null;

  return {
    vortexUserId: row.vortexUserId ?? null,
    username: row.username ?? null,
    createdAt: row.createdAt ?? null,
    lastUsed: row.lastUsed ?? null,
    hasSession: Boolean(row.session),
    hasRefreshToken: Boolean(row.refreshToken),
  };
}

function findDiscordUserByRefreshToken(refreshToken) {
  if (!refreshToken) return null;

  for (const [userId, row] of Object.entries(loadSessions())) {
    if (row?.refreshToken === refreshToken) {
      return userId;
    }
  }

  return null;
}

function findDiscordUserByVortexId(vortexUserId) {
  const target = Number(vortexUserId);
  if (!Number.isFinite(target)) return null;

  for (const [userId, row] of Object.entries(loadSessions())) {
    if (Number(row?.vortexUserId) === target) {
      return userId;
    }
  }

  return null;
}

/** Linked playvortex account metadata (persists across bot restarts and session expiry). */
export function getLinkedAccount(userId) {
  return linkedMeta(loadSessions()[userId]);
}

export function storeUserSession(userId, sessionCookie, profile) {
  const sessions = loadSessions();
  const existing = sessions[userId];
  const normalized = normalizeSessionCookie(sessionCookie);

  if (!isValidSessionCookie(normalized)) {
    throw new Error("Invalid playvortex session cookie");
  }

  const refreshToken = existing?.refreshToken || generateRefreshToken();

  sessions[userId] = {
    session: encryptSession(normalized),
    refreshToken,
    vortexUserId: profile?.id ?? existing?.vortexUserId ?? null,
    username: profile?.username ?? existing?.username ?? null,
    createdAt: existing?.createdAt ?? new Date().toISOString(),
    lastUsed: new Date().toISOString(),
    lastRefreshed: new Date().toISOString(),
  };

  saveSessions(sessions);
  return refreshToken;
}

/** Refresh a linked session using a long-lived token from the extension. */
export function refreshUserSession(refreshToken, sessionCookie, profile) {
  const normalized = normalizeSessionCookie(sessionCookie);

  if (!isValidSessionCookie(normalized)) {
    throw new Error("Invalid playvortex session cookie");
  }

  const userId = findDiscordUserByRefreshToken(refreshToken);
  if (!userId) {
    return { ok: false, error: "Unknown refresh token. Run /link once to set up auto-sync." };
  }

  const sessions = loadSessions();
  const existing = sessions[userId];
  const profileId = profile?.id ?? null;

  if (
    existing?.vortexUserId != null &&
    profileId != null &&
    Number(existing.vortexUserId) !== Number(profileId)
  ) {
    return {
      ok: false,
      error: "Signed-in playvortex account does not match your linked Discord account.",
    };
  }

  sessions[userId] = {
    ...existing,
    session: encryptSession(normalized),
    vortexUserId: profileId ?? existing?.vortexUserId ?? null,
    username: profile?.username ?? existing?.username ?? null,
    lastUsed: new Date().toISOString(),
    lastRefreshed: new Date().toISOString(),
  };

  saveSessions(sessions);

  return {
    ok: true,
    discordUserId: userId,
    username: sessions[userId].username,
    refreshToken: sessions[userId].refreshToken,
  };
}

/** Heal a linked session from a live playvortex login (no /link code needed). */
export function refreshSessionByVortexUser(sessionCookie, profile) {
  const normalized = normalizeSessionCookie(sessionCookie);

  if (!isValidSessionCookie(normalized)) {
    throw new Error("Invalid playvortex session cookie");
  }

  const profileId = profile?.id ?? null;
  if (profileId == null) {
    return { ok: false, error: "Could not resolve your playvortex account id." };
  }

  const userId = findDiscordUserByVortexId(profileId);
  if (!userId) {
    return {
      ok: false,
      error: "No Discord account is linked to this playvortex user yet. Run /link once.",
    };
  }

  const sessions = loadSessions();
  const existing = sessions[userId];
  const refreshToken = existing?.refreshToken || generateRefreshToken();

  sessions[userId] = {
    ...existing,
    session: encryptSession(normalized),
    refreshToken,
    vortexUserId: profileId,
    username: profile?.username ?? existing?.username ?? null,
    lastUsed: new Date().toISOString(),
    lastRefreshed: new Date().toISOString(),
  };

  saveSessions(sessions);

  return {
    ok: true,
    discordUserId: userId,
    username: sessions[userId].username,
    refreshToken,
  };
}

export function getUserSession(userId) {
  const sessions = loadSessions();
  const userData = sessions[userId];

  if (!userData?.session) {
    return null;
  }

  try {
    const decrypted = decryptSession(userData.session);
    const session = normalizeSessionCookie(decrypted);

    if (!isValidSessionCookie(session)) {
      return null;
    }

    return {
      session,
      vortexUserId: userData.vortexUserId,
      username: userData.username,
      createdAt: userData.createdAt,
      lastUsed: userData.lastUsed,
    };
  } catch {
    return null;
  }
}

/** Drop the playvortex cookie but keep the linked-account record. */
export function invalidateUserSession(userId) {
  const sessions = loadSessions();
  if (!sessions[userId]?.session) return;

  delete sessions[userId].session;
  saveSessions(sessions);
}

export function removeUserSession(userId) {
  const sessions = loadSessions();
  delete sessions[userId];
  saveSessions(sessions);
}

/** Ensure every linked account has a refresh token for extension auto-sync. */
export function ensureRefreshTokens() {
  const sessions = loadSessions();
  let updated = 0;

  for (const [userId, row] of Object.entries(sessions)) {
    if (!row || (!row.username && row.vortexUserId == null)) continue;
    if (row.refreshToken) continue;

    sessions[userId] = {
      ...row,
      refreshToken: generateRefreshToken(),
    };
    updated += 1;
  }

  if (updated > 0) {
    saveSessions(sessions);
  }

  return updated;
}

/** Validate stored sessions on startup; drop dead cookies but keep link metadata. */
export async function validateStoredSessions(validateFn) {
  const sessions = loadSessions();
  let valid = 0;
  let expired = 0;
  let checked = 0;

  for (const [userId, row] of Object.entries(sessions)) {
    if (!row?.session) continue;

    checked += 1;

    try {
      const decrypted = decryptSession(row.session);
      const session = normalizeSessionCookie(decrypted);

      if (!isValidSessionCookie(session)) {
        delete sessions[userId].session;
        expired += 1;
        continue;
      }

      const result = await validateFn(session);
      if (result?.valid) {
        valid += 1;
        if (result.profile?.id && !row.vortexUserId) {
          sessions[userId].vortexUserId = result.profile.id;
        }
        if (result.profile?.username && !row.username) {
          sessions[userId].username = result.profile.username;
        }
      } else {
        delete sessions[userId].session;
        expired += 1;
      }
    } catch {
      delete sessions[userId].session;
      expired += 1;
    }
  }

  saveSessions(sessions);
  return { checked, valid, expired, linked: Object.keys(sessions).length };
}

export function updateSessionUsage(userId) {
  const sessions = loadSessions();
  if (sessions[userId]) {
    sessions[userId].lastUsed = new Date().toISOString();
    saveSessions(sessions);
  }
}

export function getAllSessions() {
  return Object.entries(loadSessions())
    .filter(([, data]) => Boolean(data?.session))
    .map(([userId, data]) => ({
      userId,
      vortexUserId: data.vortexUserId,
      username: data.username,
      createdAt: data.createdAt,
      lastUsed: data.lastUsed,
    }));
}

/** All linked accounts including those with expired cookies. */
export function getAllLinkedAccounts() {
  return Object.entries(loadSessions())
    .filter(([, data]) => data?.username || data?.vortexUserId != null)
    .map(([userId, data]) => ({
      userId,
      vortexUserId: data.vortexUserId ?? null,
      username: data.username ?? null,
      hasSession: Boolean(data.session),
      hasRefreshToken: Boolean(data.refreshToken),
      createdAt: data.createdAt ?? null,
      lastUsed: data.lastUsed ?? null,
      lastRefreshed: data.lastRefreshed ?? null,
    }));
}
