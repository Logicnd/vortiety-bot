import fetch from "node-fetch";
import config from "../../config.js";
import { vortexFetch } from "../../api/utils/vortexRequest.js";

const gamesCache = {
  data: null,
  expiresAt: 0,
};

const userProfileCache = new Map();
const USER_PROFILE_CACHE_MS = 30 * 60 * 1000;
let lookupSessionCache = null;
let lookupSessionExpiresAt = 0;

export function sanitizeDisplayName(value) {
  const clean = String(value || "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim()
    .slice(0, 32);

  if (!clean) return "";
  if (/^user\d+$/i.test(clean)) return "";
  if (clean.toLowerCase() === "client") return "";
  return clean;
}

function normalizeUserProfile(profile) {
  if (!profile || typeof profile !== "object") return null;

  const username = sanitizeDisplayName(
    profile.username || profile.display_name || profile.displayName || profile.name,
  );

  if (!username) return null;

  return {
    id: profile.id ?? profile.user_id ?? null,
    username,
    avatar_url: profile.avatar_url || profile.avatarUrl || null,
  };
}

async function resolveLookupSession() {
  if (lookupSessionCache && lookupSessionExpiresAt > Date.now()) {
    return lookupSessionCache;
  }

  if (config.vortexLookupSession) {
    lookupSessionCache = config.vortexLookupSession;
    lookupSessionExpiresAt = Date.now() + USER_PROFILE_CACHE_MS;
    return lookupSessionCache;
  }

  const { getAllSessions, getUserSession } = await import("../../utils/sessionStorage.js");
  for (const { userId } of getAllSessions()) {
    const row = getUserSession(userId);
    if (row?.session) {
      lookupSessionCache = row.session;
      lookupSessionExpiresAt = Date.now() + USER_PROFILE_CACHE_MS;
      return lookupSessionCache;
    }
  }

  return null;
}

export async function fetchLocalApi(path, options = {}) {
  const response = await fetch(`http://localhost:${config.port}${path}`, {
    ...options,
    headers: {
      "x-api-key": config.apiKey,
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  return response;
}

export async function fetchGames(forceRefresh = false) {
  const now = Date.now();

  if (!forceRefresh && gamesCache.data && gamesCache.expiresAt > now) {
    return gamesCache.data;
  }

  const response = await fetchLocalApi("/api/games");

  if (!response.ok) {
    throw new Error(`Failed to fetch games (HTTP ${response.status})`);
  }

  const games = await response.json();
  gamesCache.data = games;
  gamesCache.expiresAt = now + 5 * 60 * 1000;

  return games;
}

export async function fetchGame(gameId) {
  const response = await fetchLocalApi(`/api/games/${gameId}`);

  if (response.status === 404) {
    return null;
  }

  if (!response.ok) {
    throw new Error(`Failed to fetch game (HTTP ${response.status})`);
  }

  return response.json();
}

export async function fetchWithSession(userId, path, options = {}) {
  const invalidateOnFail = Boolean(options.invalidateOnFail);
  const { getUserSession, updateSessionUsage, hydrateUserFromCloud, invalidateUserSession } =
    await import("../../utils/sessionStorage.js");
  const { normalizeSessionCookie } = await import("../../utils/sessionCookie.js");
  const { validateVortexSession } = await import("../../api/utils/vortexRequest.js");

  async function runOnce() {
    await hydrateUserFromCloud(userId);
    const sessionData = getUserSession(userId);

    if (!sessionData?.session) {
      return {
        ok: false,
        status: 401,
        data: { error: "Not authenticated" },
        sessionData: null,
        headerSession: "",
      };
    }

    const headerSession = normalizeSessionCookie(sessionData.session);
    const response = await fetchLocalApi(path, {
      headers: {
        "x-vortex-session": headerSession,
      },
    });

    const data = await response.json().catch(() => ({}));
    return {
      ok: response.ok,
      status: response.status,
      data,
      sessionData,
      headerSession,
    };
  }

  let attempt = await runOnce();

  if (!attempt.ok && attempt.status === 401) {
    await hydrateUserFromCloud(userId);
    attempt = await runOnce();
  }

  if (attempt.ok) {
    updateSessionUsage(userId);
    return { ok: true, status: attempt.status, data: attempt.data };
  }

  if (attempt.status === 401 && invalidateOnFail && attempt.headerSession) {
    const check = await validateVortexSession(attempt.headerSession).catch(() => ({
      valid: false,
    }));
    if (!check.valid) {
      invalidateUserSession(userId);
    }
  }

  return { ok: false, status: attempt.status, data: attempt.data };
}

export function formatUserList(items, emptyMessage) {
  if (!Array.isArray(items) || items.length === 0) {
    return emptyMessage;
  }

  return items
    .slice(0, 25)
    .map((item, index) => {
      const label =
        item.username ||
        item.display_name ||
        item.name ||
        item.from_username ||
        item.to_username ||
        (item.user?.username ?? null) ||
        null;

      return label ? `• ${label}` : null;
    })
    .filter(Boolean)
    .join("\n") || emptyMessage;
}

export async function searchVortexUsers(query) {
  const response = await fetch(
    `${config.vortexUrl}/api/users/search?q=${encodeURIComponent(query.trim())}`,
    {
      headers: {
        Accept: "application/json",
        Referer: `${config.vortexUrl}/`,
      },
    },
  );

  if (!response.ok) {
    throw new Error(`Search failed (HTTP ${response.status})`);
  }

  const data = await response.json();
  return Array.isArray(data) ? data : data?.users ?? data?.results ?? [];
}

export async function fetchVortex07Leaderboard(limit = 10) {
  const response = await fetch(
    `${config.vortex07ApiUrl}/leaderboard?limit=${Math.min(limit, 25)}`,
    { headers: { Accept: "application/json" } },
  );

  if (!response.ok) {
    throw new Error(`Leaderboard failed (HTTP ${response.status})`);
  }

  return response.json();
}

export async function fetchVortexUserById(userId) {
  const id = Number(userId);
  if (!Number.isFinite(id)) return null;

  const cached = userProfileCache.get(id);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const session = await resolveLookupSession();
  if (!session) return null;

  const response = await vortexFetch(`/api/users/${id}`, { sessionCookie: session });
  if (!response.ok) return null;

  const profile = normalizeUserProfile(await response.json().catch(() => null));
  userProfileCache.set(id, {
    data: profile,
    expiresAt: Date.now() + USER_PROFILE_CACHE_MS,
  });

  return profile;
}

export async function fetchVortexUsernamesByIds(userIds) {
  const map = new Map();
  const ids = [...new Set(userIds.map((value) => Number(value)).filter(Number.isFinite))];

  const results = await Promise.all(
    ids.map(async (id) => {
      const profile = await fetchVortexUserById(id).catch(() => null);
      return profile?.username ? [id, profile.username] : null;
    }),
  );

  for (const row of results) {
    if (row) map.set(row[0], row[1]);
  }

  return map;
}

export function extractUserId(item) {
  const value =
    item?.id ??
    item?.user_id ??
    item?.userId ??
    item?.friend_id ??
    item?.friendId ??
    item?.from_user_id ??
    item?.to_user_id ??
    item?.user?.id ??
    item?.user?.user_id ??
    null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

export function extractUsername(item) {
  return sanitizeDisplayName(
    item?.username ||
      item?.display_name ||
      item?.displayName ||
      item?.name ||
      item?.from_username ||
      item?.to_username ||
      item?.user?.username ||
      item?.user?.display_name ||
      "",
  );
}

export function extractAvatarUrl(item) {
  return (
    item?.avatar_url ||
    item?.avatarUrl ||
    item?.avatar ||
    item?.image_url ||
    item?.imageUrl ||
    item?.user?.avatar_url ||
    item?.user?.avatarUrl ||
    ""
  );
}

export async function fetchAvatarDataUriById(userId) {
  const id = Number(userId);
  if (!Number.isFinite(id)) return "";

  const response = await fetch(
    `${config.vortexUrl}/api/users/avatar-pictures?ids=${encodeURIComponent(String(id))}`,
    {
      headers: {
        Accept: "application/json",
        Referer: `${config.vortexUrl}/`,
      },
    },
  );

  if (!response.ok) return "";

  const data = await response.json().catch(() => ({}));
  const value = data?.[String(id)] || data?.[id] || "";
  return typeof value === "string" && value.startsWith("data:image/")
    ? value
    : "";
}
