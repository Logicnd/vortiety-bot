import express from "express";
import { authenticateApiKey } from "../middleware/auth.js";
import { postExtensionUpdate } from "../../bot/utils/discordPoster.js";
import {
  completeDiscordLink,
  recordFailedLinkAttempt,
} from "../../utils/linkStore.js";
import {
  refreshSessionByVortexUser,
  refreshUserSession,
  storeUserSession,
} from "../../utils/sessionStorage.js";
import { isValidSessionCookie, normalizeSessionCookie } from "../../utils/sessionCookie.js";
import { fetchVortexProfile, validateVortexSession } from "../utils/vortexRequest.js";
import { logApi, logError } from "../../utils/logger.js";

const router = express.Router();
const completeAttempts = new Map();

function applyDiscordCors(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
}

function isRateLimited(ip) {
  const now = Date.now();
  const bucket = completeAttempts.get(ip) || { count: 0, resetAt: now + 60_000 };
  if (now > bucket.resetAt) {
    bucket.count = 0;
    bucket.resetAt = now + 60_000;
  }
  bucket.count += 1;
  completeAttempts.set(ip, bucket);
  return bucket.count > 20;
}

async function resolveProfileFromRequest(sessionCookie, profileHint = null) {
  const profile = await fetchVortexProfile(sessionCookie, profileHint);
  if (profile?.username) return profile;

  const hint = profileHint && typeof profileHint === "object" ? profileHint : null;
  const username = String(hint?.username || hint?.display_name || hint?.name || "").trim();
  const id = hint?.id ?? hint?.userId ?? hint?.user_id ?? null;

  if (!username) return null;
  return { id, username };
}

router.use((req, res, next) => {
  applyDiscordCors(req, res);
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  next();
});

/** Unauthenticated ping so the extension can discover which port the bot is on. */
router.get("/ping", (req, res) => {
  res.json({ ok: true, service: "vortality" });
});

router.post("/extension-update", authenticateApiKey, async (req, res) => {
  const startTime = Date.now();

  try {
    const version = String(req.body?.version || "").trim();
    const message = String(req.body?.message || req.body?.changelog || "").trim();

    if (!version) {
      return res.status(400).json({ error: "Missing version" });
    }

    if (!message) {
      return res.status(400).json({ error: "Missing message or changelog" });
    }

    await postExtensionUpdate(version, message);

    logApi("POST", "/api/discord/extension-update", 200, Date.now() - startTime);
    res.json({ ok: true });
  } catch (error) {
    logError("API_ERROR", error, { endpoint: "/api/discord/extension-update" });
    res.status(500).json({ error: error.message || "Failed to post extension update" });
  }
});

router.post("/link/complete", async (req, res) => {
  const startTime = Date.now();
  const ip = String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "unknown")
    .split(",")[0]
    .trim();

  if (isRateLimited(ip)) {
    return res.status(429).json({ error: "Too many attempts. Wait a minute and try again." });
  }

  try {
    const code = String(req.body?.code || "").trim();
    const sessionCookie = normalizeSessionCookie(req.body?.sessionCookie);

    if (!code) {
      return res.status(400).json({ error: "Missing link code" });
    }

    if (!isValidSessionCookie(sessionCookie)) {
      return res.status(400).json({ error: "Not signed in on playvortex.io" });
    }

    const profile = await resolveProfileFromRequest(
      sessionCookie,
      req.body?.profileHint || null,
    );
    if (!profile?.username) {
      recordFailedLinkAttempt(code);
      return res.status(401).json({
        error:
          "Could not verify your playvortex.io session. Reload the extension, sign out and back in on playvortex.io, then try again.",
      });
    }

    const check = await validateVortexSession(sessionCookie).catch(() => ({ valid: false }));
    if (!check.valid) {
      recordFailedLinkAttempt(code);
      return res.status(401).json({
        error:
          "Your playvortex.io session could not be verified. Sign out and back in on playvortex.io, then try /link again.",
      });
    }

    const linkResult = completeDiscordLink(code);
    if (!linkResult.ok) {
      recordFailedLinkAttempt(code);
      return res.status(400).json({ error: linkResult.error });
    }

    const refreshToken = storeUserSession(linkResult.discordUserId, sessionCookie, profile);

    logApi("POST", "/api/discord/link/complete", 200, Date.now() - startTime);
    res.json({
      ok: true,
      username: profile.username,
      discordUserId: linkResult.discordUserId,
      refreshToken,
    });
  } catch (error) {
    if (error.message === "Invalid playvortex session cookie") {
      return res.status(400).json({ error: "Invalid session from playvortex.io. Try /link again." });
    }
    logError("API_ERROR", error, { endpoint: "/api/discord/link/complete" });
    res.status(500).json({ error: "Failed to complete Discord link" });
  }
});

router.post("/link/refresh", async (req, res) => {
  const startTime = Date.now();
  const ip = String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "unknown")
    .split(",")[0]
    .trim();

  if (isRateLimited(ip)) {
    return res.status(429).json({ error: "Too many attempts. Wait a minute and try again." });
  }

  try {
    const refreshToken = String(req.body?.refreshToken || "").trim();
    const sessionCookie = normalizeSessionCookie(req.body?.sessionCookie);

    if (!isValidSessionCookie(sessionCookie)) {
      return res.status(400).json({ error: "Not signed in on playvortex.io" });
    }

    const profile = await resolveProfileFromRequest(
      sessionCookie,
      req.body?.profileHint || null,
    );
    if (!profile?.username) {
      return res.status(401).json({
        error:
          "Could not verify your playvortex.io session. Reload the extension, sign out and back in on playvortex.io, then try again.",
      });
    }

    const check = await validateVortexSession(sessionCookie).catch(() => ({ valid: false }));
    if (!check.valid) {
      return res.status(401).json({
        error:
          "Your playvortex.io session could not be verified. Sign out and back in on playvortex.io, then press Sync now again.",
      });
    }

    const refreshResult = refreshToken
      ? refreshUserSession(refreshToken, sessionCookie, profile)
      : refreshSessionByVortexUser(sessionCookie, profile);

    if (!refreshResult.ok) {
      return res.status(400).json({ error: refreshResult.error });
    }

    logApi("POST", "/api/discord/link/refresh", 200, Date.now() - startTime);
    res.json({
      ok: true,
      username: refreshResult.username,
      discordUserId: refreshResult.discordUserId,
      refreshToken: refreshResult.refreshToken,
    });
  } catch (error) {
    if (error.message === "Invalid playvortex session cookie") {
      return res.status(400).json({ error: "Invalid session from playvortex.io." });
    }
    logError("API_ERROR", error, { endpoint: "/api/discord/link/refresh" });
    res.status(500).json({ error: "Failed to refresh Discord link session" });
  }
});

export default router;
