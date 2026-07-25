import express from "express";
import { log, logApi, logError } from "../../utils/logger.js";
import { authenticateApiKey } from "../middleware/auth.js";

const router = express.Router();

// Store monitoring data in memory (in production, use a database)
const monitoringData = {
    totalRequests: 0,
    successfulRequests: 0,
    failedRequests: 0,
    responseTimes: [],
    apiStatus: {
        games: { online: true, lastCheck: null, responseTime: 0 },
        external: { online: true, lastCheck: null, responseTime: 0 },
        images: { online: true, lastCheck: null, responseTime: 0 }
    },
    recentRequests: []
};

// Get overall monitoring status
router.get("/status", async (req, res) => {
  const startTime = Date.now();
  try {
    const data = {
      overallStatus: Object.values(monitoringData.apiStatus).every(api => api.online),
      uptime: process.uptime(),
      totalRequests: monitoringData.totalRequests,
      successfulRequests: monitoringData.successfulRequests,
      failedRequests: monitoringData.failedRequests,
      averageResponseTime: monitoringData.responseTimes.length > 0 
        ? Math.round(monitoringData.responseTimes.reduce((a, b) => a + b, 0) / monitoringData.responseTimes.length)
        : 0,
      apiStatus: monitoringData.apiStatus,
      lastCheck: new Date().toISOString()
    };

    logApi("GET", "/api/monitoring/status", 200, Date.now() - startTime);
    res.json(data);
  } catch (error) {
    logError("API_ERROR", error, { endpoint: "/api/monitoring/status" });
    res.status(500).json({ error: "Failed to fetch monitoring status" });
  }
});

// Get API-specific status
router.get("/status/:api", async (req, res) => {
  const startTime = Date.now();
  try {
    const { api } = req.params;
    
    if (!monitoringData.apiStatus[api]) {
      return res.status(404).json({ error: "API not found" });
    }

    logApi("GET", `/api/monitoring/status/${api}`, 200, Date.now() - startTime);
    res.json(monitoringData.apiStatus[api]);
  } catch (error) {
    logError("API_ERROR", error, { endpoint: `/api/monitoring/status/${req.params.api}` });
    res.status(500).json({ error: "Failed to fetch API status" });
  }
});

// Update API status (called by middleware)
router.post("/status/:api", authenticateApiKey, async (req, res) => {
  const startTime = Date.now();
  try {
    const { api } = req.params;
    const { online, responseTime } = req.body;
    
    if (!monitoringData.apiStatus[api]) {
      return res.status(404).json({ error: "API not found" });
    }

    monitoringData.apiStatus[api] = {
      online,
      lastCheck: new Date().toISOString(),
      responseTime: responseTime || 0
    };

    // Update overall stats
    monitoringData.totalRequests++;
    if (online) {
      monitoringData.successfulRequests++;
    } else {
      monitoringData.failedRequests++;
    }
    
    if (responseTime) {
      monitoringData.responseTimes.push(responseTime);
      // Keep only last 100 response times
      if (monitoringData.responseTimes.length > 100) {
        monitoringData.responseTimes.shift();
      }
    }

    // Add to recent requests
    monitoringData.recentRequests.unshift({
      api,
      status: online ? 'success' : 'failed',
      responseTime: responseTime || 0,
      timestamp: new Date().toISOString()
    });
    
    // Keep only last 50 requests
    if (monitoringData.recentRequests.length > 50) {
      monitoringData.recentRequests.pop();
    }

    logApi("POST", `/api/monitoring/status/${api}`, 200, Date.now() - startTime);
    res.json({ success: true });
  } catch (error) {
    logError("API_ERROR", error, { endpoint: `/api/monitoring/status/${req.params.api}` });
    res.status(500).json({ error: "Failed to update API status" });
  }
});

// Get recent requests
router.get("/requests", async (req, res) => {
  const startTime = Date.now();
  try {
    const limit = parseInt(req.query.limit) || 20;
    const requests = monitoringData.recentRequests.slice(0, limit);

    logApi("GET", "/api/monitoring/requests", 200, Date.now() - startTime);
    res.json({ requests });
  } catch (error) {
    logError("API_ERROR", error, { endpoint: "/api/monitoring/requests" });
    res.status(500).json({ error: "Failed to fetch recent requests" });
  }
});

// Get statistics
router.get("/stats", async (req, res) => {
  const startTime = Date.now();
  try {
    const stats = {
      totalRequests: monitoringData.totalRequests,
      successfulRequests: monitoringData.successfulRequests,
      failedRequests: monitoringData.failedRequests,
      successRate: monitoringData.totalRequests > 0 
        ? ((monitoringData.successfulRequests / monitoringData.totalRequests) * 100).toFixed(2)
        : 0,
      averageResponseTime: monitoringData.responseTimes.length > 0 
        ? Math.round(monitoringData.responseTimes.reduce((a, b) => a + b, 0) / monitoringData.responseTimes.length)
        : 0,
      uptime: process.uptime()
    };

    logApi("GET", "/api/monitoring/stats", 200, Date.now() - startTime);
    res.json(stats);
  } catch (error) {
    logError("API_ERROR", error, { endpoint: "/api/monitoring/stats" });
    res.status(500).json({ error: "Failed to fetch statistics" });
  }
});

// Reset monitoring data (admin only)
router.post("/reset", authenticateApiKey, async (req, res) => {
  const startTime = Date.now();
  try {
    monitoringData.totalRequests = 0;
    monitoringData.successfulRequests = 0;
    monitoringData.failedRequests = 0;
    monitoringData.responseTimes = [];
    monitoringData.recentRequests = [];

    logApi("POST", "/api/monitoring/reset", 200, Date.now() - startTime);
    res.json({ success: true, message: "Monitoring data reset" });
  } catch (error) {
    logError("API_ERROR", error, { endpoint: "/api/monitoring/reset" });
    res.status(500).json({ error: "Failed to reset monitoring data" });
  }
});

export default router;
