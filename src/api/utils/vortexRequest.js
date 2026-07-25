import fetch from "node-fetch";
import config from "../../config.js";
import { normalizeSessionCookie } from "../../utils/sessionCookie.js";

const VORTEX_FETCH_TIMEOUT_MS = 8_000;

export function getVortexHeaders(sessionCookie) {
  const headers = {
    Accept: "application/json",
    Referer: `${config.vortexUrl}/`,
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    "Accept-Encoding": "identity",
  };

  const cookie = normalizeSessionCookie(sessionCookie);
  if (cookie) {
    headers.Cookie = cookie;
  }

  return headers;
}

export async function vortexFetch(endpoint, options = {}) {
  const { sessionCookie, headers, timeoutMs = VORTEX_FETCH_TIMEOUT_MS, ...rest } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(`${config.vortexUrl}${endpoint}`, {
      ...rest,
      signal: controller.signal,
      headers: {
        ...getVortexHeaders(sessionCookie),
        ...headers,
      },
    });
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new Error(`playvortex.io timed out (${endpoint})`);
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export async function vortexFetchImage(url) {
  return fetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      Referer: `${config.vortexUrl}/home`,
    },
  });
}

function extractCookieHeader(response) {
  const rawCookies = response.headers.raw()?.["set-cookie"];

  if (!rawCookies?.length) {
    return null;
  }

  return rawCookies.map((cookie) => cookie.split(";")[0]).join("; ");
}

function normalizeProfile(profile) {
  if (!profile || typeof profile !== "object") {
    return null;
  }

  return {
    id: profile.id ?? profile.user_id ?? null,
    username: profile.username ?? profile.display_name ?? profile.name ?? null,
    raw: profile,
  };
}

export async function loginToVortex(username, password, fingerprint = "", fpToken = "") {
  const body = new URLSearchParams({
    username: username.trim(),
    password,
    fingerprint: fingerprint || "",
    fp_token: fpToken || "",
  });

  const response = await fetch(`${config.vortexUrl}/login`, {
    method: "POST",
    headers: {
      ...getVortexHeaders(),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: body.toString(),
    redirect: "manual",
  });

  if (!response.ok) {
    const errorBody = await response.json().catch(() => ({}));
    throw new Error(errorBody.detail || "Invalid username or password.");
  }

  const sessionCookie = extractCookieHeader(response);

  if (!sessionCookie) {
    throw new Error("Login succeeded but playvortex.io did not return a session.");
  }

  const profile = await fetchVortexProfile(sessionCookie);

  return {
    sessionCookie,
    profile,
  };
}

export async function validateVortexSession(sessionCookie) {
  const profile = await fetchVortexProfile(sessionCookie);

  if (profile) {
    return { valid: true, profile };
  }

  const friendsResponse = await vortexFetch("/api/friends", { sessionCookie });

  if (friendsResponse.ok) {
    return { valid: true, profile: null };
  }

  if (friendsResponse.status === 401) {
    return { valid: false, profile: null };
  }

  throw new Error("Unable to validate Vortex session");
}

export async function fetchVortexProfile(sessionCookie, profileHint = null) {
  const hinted = normalizeProfile(profileHint);
  const profileEndpoints = ["/me", "/api/users/me"];

  for (const endpoint of profileEndpoints) {
    try {
      const response = await vortexFetch(endpoint, { sessionCookie });

      if (response.ok) {
        const profile = normalizeProfile(await response.json());
        if (profile?.username) return profile;
      }
    } catch {
      // Try the next profile endpoint.
    }
  }

  try {
    const friendsResponse = await vortexFetch("/api/friends", { sessionCookie });
    if (friendsResponse.ok && hinted?.username) {
      return hinted;
    }
  } catch {
    // Session could not be validated.
  }

  return hinted?.username ? hinted : null;
}

export async function logoutVortexSession(sessionCookie) {
  if (!sessionCookie) {
    return;
  }

  try {
    await vortexFetch("/logout", {
      method: "POST",
      sessionCookie,
    });
  } catch {
    // Best-effort remote logout.
  }
}
