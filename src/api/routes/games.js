import express from "express";
import { log, logApi, logError } from "../../utils/logger.js";
import { authenticateApiKey } from "../middleware/auth.js";
import config from "../../config.js";
import { vortexFetch } from "../utils/vortexRequest.js";

const router = express.Router();

// Proxy for playvortex.io games
router.get("/", authenticateApiKey, async (req, res) => {
  const startTime = Date.now();
  try {
    const response = await vortexFetch("/api/games");
    const duration = Date.now() - startTime;
    logApi("GET", "/api/games", response.status, duration);
    
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();
    res.json(data);
  } catch (error) {
    logError("API_ERROR", error, { endpoint: "/api/games" });
    res.status(500).json({ error: "Failed to fetch games from playvortex.io API" });
  }
});

// Proxy for playvortex.io specific game
router.get("/:id", authenticateApiKey, async (req, res) => {
  const startTime = Date.now();
  try {
    const response = await vortexFetch(`/api/games/${req.params.id}`);
    const duration = Date.now() - startTime;
    logApi("GET", `/api/games/${req.params.id}`, response.status, duration);
    
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();
    res.json(data);
  } catch (error) {
    logError("API_ERROR", error, { endpoint: `/api/games/${req.params.id}` });
    res.status(500).json({ error: "Failed to fetch game from playvortex.io API" });
  }
});

export default router;
