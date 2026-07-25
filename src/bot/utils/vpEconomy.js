/**
 * Discord /economy → public vortiety-economy API (own Upstash Redis).
 * Falls back to local file ledger when the cloud API is offline.
 * Not Vortex07-API / forum Redis.
 */
import { createHmac } from "node:crypto";
import fetch from "node-fetch";
import config from "../../config.js";
import {
  getWallet,
  claimDaily,
  claimWeekly,
  buyItem,
  equipItem,
  startBind,
  ECONOMY_CATALOG,
} from "../economy/store.js";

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

function preferLocal() {
  const mode = String(process.env.ECONOMY_MODE || config.economyMode || "auto")
    .trim()
    .toLowerCase();
  return mode === "local";
}

function preferCloudOnly() {
  const mode = String(process.env.ECONOMY_MODE || config.economyMode || "auto")
    .trim()
    .toLowerCase();
  return mode === "cloud";
}

function stringifyErrorDetail(value) {
  if (value == null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (typeof value === "object") {
    if (typeof value.message === "string") return value.message;
    if (typeof value.error === "string") return value.error;
    if (typeof value.code === "string") return value.code;
    try {
      return JSON.stringify(value);
    } catch {
      return "unknown-error";
    }
  }
  return String(value);
}

function isCloudUnavailable(error) {
  const msg = stringifyErrorDetail(error?.message) || stringifyErrorDetail(error);
  const status = Number(error?.status) || 0;
  return (
    status === 404 ||
    status >= 500 ||
    /DEPLOYMENT_NOT_FOUND|timed out|ENOTFOUND|ECONNREFUSED|fetch failed|REDIS_URL missing|db-error|not found on Vercel/i.test(
      msg,
    )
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
    if (!response.ok || data?.ok === false) {
      const detail =
        stringifyErrorDetail(data?.error) ||
        stringifyErrorDetail(data?.message) ||
        `Economy HTTP ${response.status}`;
      const err = new Error(detail);
      err.status = response.status;
      err.data = data;
      throw err;
    }
    return data;
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new Error("Economy API timed out");
    }
    if (error instanceof Error) throw error;
    throw new Error(stringifyErrorDetail(error) || "Economy request failed");
  } finally {
    clearTimeout(timer);
  }
}

export function formatVpApiError(error) {
  const msg = stringifyErrorDetail(error?.message) || stringifyErrorDetail(error) || "";
  if (/DEPLOYMENT_NOT_FOUND|404|not found on Vercel/i.test(msg)) {
    return "Economy API not deployed yet — vortiety-economy is offline.";
  }
  if (/REDIS_URL missing|db-error|redis/i.test(msg)) {
    return "Economy Redis not configured — set REDIS_URL on vortiety-economy.";
  }
  if (/timed out|ENOTFOUND|ECONNREFUSED|fetch failed/i.test(msg)) {
    return "Economy API unreachable — check VORTIETY_ECONOMY_URL.";
  }
  if (error?.data?.error === "forbidden" || error?.status === 403) {
    return "Economy auth failed — ECONOMY_SECRET must match the API.";
  }
  return msg || "Economy hiccup. Try again.";
}

async function withCloudFallback(cloudFn, localFn) {
  if (preferLocal()) return localFn();
  try {
    return await cloudFn();
  } catch (error) {
    if (preferCloudOnly() || !isCloudUnavailable(error)) throw error;
    console.warn("[vpEconomy] cloud unavailable, using local ledger:", formatVpApiError(error));
    return localFn();
  }
}

export async function fetchVpWallet(discordId) {
  const id = String(discordId);
  return withCloudFallback(
    () =>
      economyFetch(
        `/v1/economy/wallet?discordId=${encodeURIComponent(id)}&grantVortality=1`,
        { method: "GET", action: "wallet", discordId: id },
      ),
    () => getWallet(id, { grantVortality: true }),
  );
}

export async function claimVpDaily(discordId) {
  const id = String(discordId);
  return withCloudFallback(
    () =>
      economyFetch("/v1/economy/daily", {
        method: "POST",
        action: "daily",
        discordId: id,
        body: { discordId: id },
      }),
    () => claimDaily(id),
  );
}

export async function claimVpWeekly(discordId) {
  const id = String(discordId);
  return withCloudFallback(
    () =>
      economyFetch("/v1/economy/weekly", {
        method: "POST",
        action: "weekly",
        discordId: id,
        body: { discordId: id },
      }),
    () => claimWeekly(id),
  );
}

export async function fetchVpCatalog() {
  return withCloudFallback(async () => {
    const url = `${apiBase()}/v1/economy/catalog`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8_000);
    try {
      const response = await fetch(url, {
        headers: { Accept: "application/json" },
        signal: controller.signal,
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data?.ok === false) {
        throw new Error(
          stringifyErrorDetail(data?.error) || `catalog HTTP ${response.status}`,
        );
      }
      return data;
    } finally {
      clearTimeout(timer);
    }
  }, () => ({ ok: true, catalog: ECONOMY_CATALOG }));
}

export async function purchaseVpItem(discordId, itemId) {
  const id = String(discordId);
  return withCloudFallback(
    () =>
      economyFetch("/v1/economy/buy", {
        method: "POST",
        action: "buy",
        discordId: id,
        body: { discordId: id, itemId },
      }),
    () => buyItem(id, itemId),
  );
}

export async function equipVpItem(discordId, itemId) {
  const id = String(discordId);
  return withCloudFallback(
    () =>
      economyFetch("/v1/economy/equip", {
        method: "POST",
        action: "equip",
        discordId: id,
        body: { discordId: id, itemId },
      }),
    () => equipItem(id, itemId),
  );
}

export async function startVpBind(discordId) {
  // Bind must hit the public cloud API so the extension chip can complete it.
  // Do not fall back to local file codes (friends / other machines cannot redeem those).
  if (preferLocal()) {
    return startBind(String(discordId));
  }
  const id = String(discordId);
  return economyFetch("/v1/economy/bind/start", {
    method: "POST",
    action: "bind-start",
    discordId: id,
    body: { discordId: id },
  });
}
