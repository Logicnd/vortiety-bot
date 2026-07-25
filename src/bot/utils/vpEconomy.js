/**
 * Discord /economy → public vortiety-economy API (own Upstash Redis).
 * Not Vortex07-API / forum Redis.
 */
import { createHmac } from "node:crypto";
import fetch from "node-fetch";
import config from "../../config.js";

function apiBase() {
  return String(
    config.vortietyEconomyUrl || "https://vortiety-economy.vercel.app",
  ).replace(/\/$/, "");
}

function economySecret() {
  return (
    process.env.ECONOMY_SECRET ||
    config.economySecret ||
    "vortex07-vote-hmac-v2-5-0-playvortex"
  );
}

function signHeaders(action, discordId) {
  const ts = String(Date.now());
  const payload = `economy|${action}|${discordId}|${ts}`;
  const signature = createHmac("sha256", economySecret())
    .update(payload)
    .digest("hex");
  return {
    Accept: "application/json",
    "Content-Type": "application/json",
    "X-Vortex07-Timestamp": ts,
    "X-Vortex07-Signature": signature,
  };
}

async function economyFetch(path, { method = "GET", action, discordId, body } = {}) {
  const url = `${apiBase()}${path}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);

  try {
    const response = await fetch(url, {
      method,
      headers: signHeaders(action, discordId),
      body: body != null ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok && data?.ok !== false) {
      const err = new Error(data.error || `Economy HTTP ${response.status}`);
      err.status = response.status;
      err.data = data;
      throw err;
    }
    return data;
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new Error("Economy API timed out");
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export function formatVpApiError(error) {
  const msg = String(error?.message || error || "");
  if (/timed out|ENOTFOUND|ECONNREFUSED|fetch failed/i.test(msg)) {
    return "Economy API unreachable — check VORTIETY_ECONOMY_URL.";
  }
  if (error?.data?.error === "forbidden" || error?.status === 403) {
    return "Economy auth failed — ECONOMY_SECRET must match the API.";
  }
  return msg || "Economy hiccup. Try again.";
}

export async function fetchVpWallet(discordId) {
  const id = String(discordId);
  return economyFetch(
    `/v1/economy/wallet?discordId=${encodeURIComponent(id)}&grantVortality=1`,
    { method: "GET", action: "wallet", discordId: id },
  );
}

export async function claimVpDaily(discordId) {
  const id = String(discordId);
  return economyFetch("/v1/economy/daily", {
    method: "POST",
    action: "daily",
    discordId: id,
    body: { discordId: id },
  });
}

export async function claimVpWeekly(discordId) {
  const id = String(discordId);
  return economyFetch("/v1/economy/weekly", {
    method: "POST",
    action: "weekly",
    discordId: id,
    body: { discordId: id },
  });
}

export async function fetchVpCatalog() {
  const url = `${apiBase()}/v1/economy/catalog`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8_000);
  try {
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.error || `catalog HTTP ${response.status}`);
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}

export async function purchaseVpItem(discordId, itemId) {
  const id = String(discordId);
  return economyFetch("/v1/economy/buy", {
    method: "POST",
    action: "buy",
    discordId: id,
    body: { discordId: id, itemId },
  });
}

export async function equipVpItem(discordId, itemId) {
  const id = String(discordId);
  return economyFetch("/v1/economy/equip", {
    method: "POST",
    action: "equip",
    discordId: id,
    body: { discordId: id, itemId },
  });
}

export async function startVpBind(discordId) {
  const id = String(discordId);
  return economyFetch("/v1/economy/bind/start", {
    method: "POST",
    action: "bind-start",
    discordId: id,
    body: { discordId: id },
  });
}
