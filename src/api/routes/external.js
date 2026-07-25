import express from "express";
import { logApi, logError } from "../../utils/logger.js";
import { authenticateApiKey } from "../middleware/auth.js";
import {
  fetchVortexProfile,
  validateVortexSession,
  vortexFetch,
} from "../utils/vortexRequest.js";
import { normalizeSessionCookie } from "../../utils/sessionCookie.js";

const router = express.Router();

const SESSION_EXPIRED_MSG =
  "Session expired. Press **Sync now** in Vortex07 Settings on playvortex.io.";

async function readSessionHeader(req) {
  return normalizeSessionCookie(req.headers["x-vortex-session"]);
}

async function proxyVortexGet(req, res, endpoints, errorMessage, options = {}) {
  const endpointList = Array.isArray(endpoints) ? endpoints : [endpoints];
  const emptyOn404 = Boolean(options.emptyOn404);
  const startTime = Date.now();

  try {
    const sessionCookie = await readSessionHeader(req);

    if (!sessionCookie) {
      return res.status(401).json({ error: "Missing Vortex session. Use /link first." });
    }

    let lastStatus = 0;

    for (const endpoint of endpointList) {
      const response = await vortexFetch(endpoint, { sessionCookie });
      lastStatus = response.status;
      logApi("GET", endpoint, response.status, Date.now() - startTime);

      if (response.ok) {
        return res.json(await response.json());
      }

      if (response.status === 404 && emptyOn404) {
        return res.json([]);
      }

      if (response.status !== 401) {
        continue;
      }
    }

    if (lastStatus === 401) {
      const check = await validateVortexSession(sessionCookie).catch(() => ({ valid: false }));
      if (!check.valid) {
        return res.status(401).json({ error: SESSION_EXPIRED_MSG });
      }

      return res.status(503).json({
        error: "playvortex.io could not load this right now. Try again in a minute.",
      });
    }

    throw new Error(`HTTP ${lastStatus || 500}`);
  } catch (error) {
    logError("API_ERROR", error, { endpoints: endpointList });
    res.status(500).json({ error: errorMessage });
  }
}

router.get("/friends", authenticateApiKey, async (req, res) => {
  await proxyVortexGet(req, res, "/api/friends", "Failed to fetch friends");
});

router.get("/friend-requests", authenticateApiKey, async (req, res) => {
  await proxyVortexGet(
    req,
    res,
    "/api/friends/requests/incoming",
    "Failed to fetch friend requests",
    { emptyOn404: true },
  );
});

router.get("/me", authenticateApiKey, async (req, res) => {
  const startTime = Date.now();

  try {
    const sessionCookie = await readSessionHeader(req);

    if (!sessionCookie) {
      return res.status(401).json({ error: "Missing Vortex session. Use /link first." });
    }

    const profile = await fetchVortexProfile(sessionCookie);

    if (!profile) {
      const check = await validateVortexSession(sessionCookie).catch(() => ({ valid: false }));
      if (!check.valid) {
        return res.status(401).json({ error: SESSION_EXPIRED_MSG });
      }

      return res.json({
        linked: true,
        username: null,
        message: "Session is valid, but playvortex.io did not expose profile details.",
      });
    }

    logApi("GET", "/api/external/me", 200, Date.now() - startTime);
    res.json(profile);
  } catch (error) {
    logError("API_ERROR", error, { endpoint: "/api/external/me" });
    res.status(500).json({ error: "Failed to fetch profile" });
  }
});

export default router;
