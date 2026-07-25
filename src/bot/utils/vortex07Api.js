import { createHmac } from "node:crypto";
import fetch from "node-fetch";
import config from "../../config.js";

/** Read-only bot identity for Vortex07 GET routes that require voterId. */
export const BOT_VOTER_ID = "vortality-discord-bot";

const CACHE_MS = 60_000;
const cache = new Map();

function cacheKey(route, params) {
  return `${route}?${new URLSearchParams(params).toString()}`;
}

function readCache(key) {
  const row = cache.get(key);
  if (row && row.expiresAt > Date.now()) return row.data;
  return null;
}

function writeCache(key, data) {
  cache.set(key, { data, expiresAt: Date.now() + CACHE_MS });
}

async function v07Fetch(path, params = {}, { cacheable = false, headers = {} } = {}) {
  const base = String(config.vortex07ApiUrl || "").replace(/\/$/, "");
  const url = new URL(`${base}${path}`);
  for (const [key, value] of Object.entries(params)) {
    if (value != null && value !== "") {
      url.searchParams.set(key, String(value));
    }
  }

  const key = cacheKey(path, params);
  if (cacheable) {
    const hit = readCache(key);
    if (hit) return hit;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8_000);

  try {
    const response = await fetch(url, {
      headers: { Accept: "application/json", ...headers },
      signal: controller.signal,
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const err = new Error(data.error || `Vortex07 API HTTP ${response.status}`);
      err.status = response.status;
      err.data = data;
      throw err;
    }

    if (cacheable) writeCache(key, data);
    return data;
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new Error("Vortex07 API timed out");
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export function voterParams(actorUserId = null) {
  const params = { voterId: BOT_VOTER_ID };
  if (actorUserId) params.actorUserId = String(actorUserId);
  return params;
}

export async function fetchV07Health() {
  return v07Fetch("/health", {}, { cacheable: true });
}

export async function fetchV07Reputation(userId, actorUserId = null) {
  return v07Fetch("/reputation", {
    userId: String(userId),
    ...voterParams(actorUserId),
  });
}

export async function fetchV07PlayersBatch(userIds, actorUserId = null) {
  const ids = [...new Set(userIds.map((id) => Number(id)).filter(Number.isFinite))];
  if (!ids.length) return { results: [] };

  return v07Fetch("/players/batch", {
    ids: ids.join(","),
    ...voterParams(actorUserId),
  });
}

export async function fetchV07Activity(limit = 10) {
  return v07Fetch("/activity", {
    voterId: BOT_VOTER_ID,
    limit: Math.min(Math.max(limit, 1), 25),
  });
}

export async function fetchV07Status(userId) {
  return v07Fetch("/status", {
    userId: String(userId),
    voterId: BOT_VOTER_ID,
  });
}

export async function fetchV07Guestbook(profileUserId, limit = 10) {
  return v07Fetch("/guestbook", {
    profileUserId: String(profileUserId),
    voterId: BOT_VOTER_ID,
    limit: Math.min(Math.max(limit, 1), 20),
  });
}

export async function fetchV07ProfileViews(userId) {
  return v07Fetch("/profile-views", {
    userId: String(userId),
    voterId: BOT_VOTER_ID,
  });
}

export async function fetchV07GameVotes(gameId) {
  return v07Fetch("/game-votes", {
    gameId: String(gameId),
    voterId: BOT_VOTER_ID,
  });
}

export async function fetchV07GameComments(gameId, limit = 10) {
  return v07Fetch(
    "/game-comments",
    {
      gameId: String(gameId),
      voterId: BOT_VOTER_ID,
      limit: Math.min(Math.max(limit, 1), 20),
    },
    { cacheable: false },
  );
}

export async function fetchV07ForumThreads(category = "general", limit = 10) {
  return v07Fetch("/forum", {
    action: "threads",
    category,
    limit: Math.min(Math.max(limit, 1), 25),
    voterId: BOT_VOTER_ID,
  });
}

/* VP economy moved to local Vortality ledger — see utils/vpEconomy.js */
