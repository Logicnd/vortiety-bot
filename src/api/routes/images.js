import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { authenticateApiKey } from "../middleware/auth.js";
import { log, logApi, logError } from "../../utils/logger.js";
import { getGameThumbnailUrl } from "../../utils/vortexAssets.js";
import { vortexFetch, vortexFetchImage } from "../utils/vortexRequest.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = express.Router();

async function resolveThumbnailUrl(id) {
  const response = await vortexFetch(`/api/games/${id}`);

  if (response.ok) {
    const game = await response.json();
    return getGameThumbnailUrl(game.id, game.thumbnail_version);
  }

  return getGameThumbnailUrl(id);
}

// Serve local game icon
router.get("/game-icon/:id", async (req, res) => {
  const startTime = Date.now();
  try {
    const { id } = req.params;
    const iconPath = path.join(__dirname, "../../../assets/gameIcons", String(id));
    
    // Check if icon exists locally
    if (fs.existsSync(iconPath)) {
      const files = fs.readdirSync(iconPath);
      const pngFile = files.find(f => f.endsWith(".png"));
      
      if (pngFile) {
        const filePath = path.join(iconPath, pngFile);
        logApi("GET", `/api/images/game-icon/${id}`, 200, Date.now() - startTime);
        return res.sendFile(filePath);
      }
    }
    
    // If not found locally, try to fetch from playvortex.io
    const imageUrl = await resolveThumbnailUrl(id);
    log("INFO", `Fetching image from: ${imageUrl}`);
    
    const response = await vortexFetchImage(imageUrl);
    
    if (response.ok) {
      const buffer = await response.buffer();
      res.set("Content-Type", "image/png");
      logApi("GET", `/api/images/game-icon/${id}`, 200, Date.now() - startTime);
      return res.send(buffer);
    }
    
    // Return 404 if not found
    logApi("GET", `/api/images/game-icon/${id}`, 404, Date.now() - startTime);
    res.status(404).json({ error: "Game icon not found" });
  } catch (error) {
    logError("API_ERROR", error, { endpoint: `/api/images/game-icon/${req.params.id}` });
    res.status(500).json({ error: "Failed to fetch game icon", message: error.message });
  }
});

// Download and save game icon from playvortex.io
router.post("/game-icon/:id/save", authenticateApiKey, async (req, res) => {
  const startTime = Date.now();
  try {
    const { id } = req.params;
    const iconPath = path.join(__dirname, "../../../assets/gameIcons", String(id));
    
    // Create directory if it doesn't exist
    if (!fs.existsSync(iconPath)) {
      fs.mkdirSync(iconPath, { recursive: true });
    }
    
    const imageUrl = await resolveThumbnailUrl(id);
    log("INFO", `Downloading image from: ${imageUrl}`);
    
    const response = await vortexFetchImage(imageUrl);
    
    if (!response.ok) {
      logApi("POST", `/api/images/game-icon/${id}/save`, 404, Date.now() - startTime);
      return res.status(404).json({ error: "Game icon not found on playvortex.io" });
    }
    
    const buffer = await response.buffer();
    const filePath = path.join(iconPath, `${id}.png`);
    
    // Save the image
    fs.writeFileSync(filePath, buffer);
    
    logApi("POST", `/api/images/game-icon/${id}/save`, 200, Date.now() - startTime);
    res.json({ success: true, message: "Game icon saved successfully", path: filePath });
  } catch (error) {
    logError("API_ERROR", error, { endpoint: `/api/images/game-icon/${req.params.id}/save` });
    res.status(500).json({ error: "Failed to save game icon", message: error.message });
  }
});

// Batch download game icons
router.post("/game-icons/batch-save", authenticateApiKey, async (req, res) => {
  const startTime = Date.now();
  try {
    const { ids } = req.body;
    
    if (!ids || !Array.isArray(ids)) {
      return res.status(400).json({ error: "Invalid request: ids array required" });
    }
    
    const results = [];
    
    for (const id of ids) {
      try {
        const iconPath = path.join(__dirname, "../../../assets/gameIcons", String(id));
        
        // Create directory if it doesn't exist
        if (!fs.existsSync(iconPath)) {
          fs.mkdirSync(iconPath, { recursive: true });
        }
        
        const imageUrl = await resolveThumbnailUrl(id);
        const response = await vortexFetchImage(imageUrl);
        
        if (response.ok) {
          const buffer = await response.buffer();
          const filePath = path.join(iconPath, `${id}.png`);
          fs.writeFileSync(filePath, buffer);
          results.push({ id, success: true });
        } else {
          results.push({ id, success: false, error: "Not found on playvortex.io" });
        }
      } catch (error) {
        results.push({ id, success: false, error: error.message });
      }
    }
    
    const successCount = results.filter(r => r.success).length;
    logApi("POST", "/api/images/game-icons/batch-save", 200, Date.now() - startTime);
    res.json({
      success: true,
      total: ids.length,
      successful: successCount,
      failed: ids.length - successCount,
      results,
    });
  } catch (error) {
    logError("API_ERROR", error, { endpoint: "/api/images/game-icons/batch-save" });
    res.status(500).json({ error: "Failed to batch save game icons", message: error.message });
  }
});

// List locally saved game icons
router.get("/game-icons", async (req, res) => {
  const startTime = Date.now();
  try {
    const iconsPath = path.join(__dirname, "../../../assets/gameIcons");
    
    if (!fs.existsSync(iconsPath)) {
      logApi("GET", "/api/images/game-icons", 200, Date.now() - startTime);
      return res.json({ icons: [] });
    }
    
    const directories = fs.readdirSync(iconsPath, { withFileTypes: true });
    const icons = [];
    
    for (const dir of directories) {
      if (dir.isDirectory()) {
        const dirPath = path.join(iconsPath, dir.name);
        const files = fs.readdirSync(dirPath);
        const pngFile = files.find(f => f.endsWith(".png"));
        
        if (pngFile) {
          icons.push({
            id: dir.name,
            filename: pngFile,
            path: path.join(dirPath, pngFile),
          });
        }
      }
    }
    
    logApi("GET", "/api/images/game-icons", 200, Date.now() - startTime);
    res.json({ icons });
  } catch (error) {
    logError("API_ERROR", error, { endpoint: "/api/images/game-icons" });
    res.status(500).json({ error: "Failed to list game icons", message: error.message });
  }
});

// Vertex Points currency icon (same asset as Vortex07 extension)
router.get("/vertex-coin", (req, res) => {
  const coinPath = path.join(__dirname, "../../../assets/VertexCoin.png");
  if (!fs.existsSync(coinPath)) {
    res.status(404).json({ error: "VertexCoin asset missing" });
    return;
  }
  res.set("Cache-Control", "public, max-age=86400");
  res.set("Content-Type", "image/png");
  res.sendFile(coinPath);
});

export default router;
