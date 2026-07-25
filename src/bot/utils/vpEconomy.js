/**
 * Discord command helpers — local Vortality ledger (no Vortex07-API).
 */
import {
  getWallet,
  claimDaily,
  claimWeekly,
  buyItem,
  equipItem,
  startBind,
  ECONOMY_CATALOG,
} from "../economy/store.js";

export function formatVpApiError(error) {
  const msg = String(error?.message || error || "");
  if (/ENOENT|EACCES|EPERM/i.test(msg)) return "Economy storage failed — check data/economy permissions.";
  return msg || "Economy hiccup. Try again.";
}

export async function fetchVpWallet(discordId) {
  return getWallet(String(discordId), { grantVortality: true });
}

export async function claimVpDaily(discordId) {
  return claimDaily(String(discordId));
}

export async function claimVpWeekly(discordId) {
  return claimWeekly(String(discordId));
}

export async function fetchVpCatalog() {
  return { ok: true, catalog: ECONOMY_CATALOG };
}

export async function purchaseVpItem(discordId, itemId) {
  return buyItem(String(discordId), itemId);
}

export async function equipVpItem(discordId, itemId) {
  return equipItem(String(discordId), itemId);
}

export async function startVpBind(discordId) {
  return startBind(String(discordId));
}
