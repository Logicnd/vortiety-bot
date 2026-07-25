/**
 * Public HTTP surface for Vortex07 extension VP chip.
 * Lives on Vortality — not Vortex07-API.
 */
import { Router } from "express";
import {
  ECONOMY_CATALOG,
  getWallet,
  claimDaily,
  claimWeekly,
  buyItem,
  equipItem,
  startBind,
  completeBind,
  getMeByPlayvortex,
  claimDailyByPlayvortex,
} from "../../bot/economy/store.js";

const router = Router();

function isSnowflake(id) {
  return /^\d{17,20}$/.test(String(id || ""));
}

function parsePv(value) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1) return null;
  return n;
}

router.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

router.get("/catalog", (_req, res) => {
  res.json({ ok: true, catalog: ECONOMY_CATALOG });
});

router.get("/wallet", (req, res) => {
  const discordId = String(req.query.discordId || "");
  if (!isSnowflake(discordId)) return res.status(400).json({ ok: false, error: "bad-discord-id" });
  const grant = req.query.grantVortality === "1";
  res.json(getWallet(discordId, { grantVortality: grant }));
});

router.get("/me", (req, res) => {
  const playvortexId = parsePv(req.query.playvortexId);
  if (playvortexId === null) return res.status(400).json({ ok: false, error: "bad-playvortex-id" });
  res.json(getMeByPlayvortex(playvortexId));
});

router.post("/daily", (req, res) => {
  const discordId = req.body?.discordId ? String(req.body.discordId) : null;
  const playvortexId = parsePv(req.body?.playvortexId);

  if (discordId && isSnowflake(discordId)) {
    return res.json(claimDaily(discordId));
  }
  if (playvortexId !== null) {
    const result = claimDailyByPlayvortex(playvortexId);
    if (result.error === "not-bound") return res.status(400).json(result);
    return res.json(result);
  }
  return res.status(400).json({ ok: false, error: "need-discord-or-playvortex-id" });
});

router.post("/weekly", (req, res) => {
  const discordId = String(req.body?.discordId || "");
  if (!isSnowflake(discordId)) return res.status(400).json({ ok: false, error: "bad-discord-id" });
  res.json(claimWeekly(discordId));
});

router.post("/buy", (req, res) => {
  const discordId = String(req.body?.discordId || "");
  const itemId = String(req.body?.itemId || "").toLowerCase();
  if (!isSnowflake(discordId)) return res.status(400).json({ ok: false, error: "bad-discord-id" });
  if (!itemId) return res.status(400).json({ ok: false, error: "need-item" });
  res.json(buyItem(discordId, itemId, { haveRep: Number(req.body?.haveRep) || 0 }));
});

router.post("/equip", (req, res) => {
  const discordId = String(req.body?.discordId || "");
  const itemId = String(req.body?.itemId || "").toLowerCase();
  if (!isSnowflake(discordId)) return res.status(400).json({ ok: false, error: "bad-discord-id" });
  if (!itemId) return res.status(400).json({ ok: false, error: "need-item" });
  res.json(equipItem(discordId, itemId));
});

router.post("/bind/start", (req, res) => {
  const discordId = String(req.body?.discordId || "");
  if (!isSnowflake(discordId)) return res.status(400).json({ ok: false, error: "bad-discord-id" });
  res.json(startBind(discordId));
});

router.post("/bind/complete", (req, res) => {
  const playvortexId = parsePv(req.body?.playvortexId);
  const code = req.body?.code;
  if (playvortexId === null) return res.status(400).json({ ok: false, error: "bad-playvortex-id" });
  if (!code) return res.status(400).json({ ok: false, error: "need-code" });
  const result = completeBind(playvortexId, code);
  res.status(result.ok ? 200 : 400).json(result);
});

export default router;
