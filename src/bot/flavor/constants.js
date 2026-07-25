import config from "../../config.js";
import { KNOWN_CHANNELS } from "../lib/guild-snapshot.js";

export const TIER = {
  MASTER: "master",
  ADMIN: "admin",
  MEMBER: "member",
};

export const FALLBACK_MASTER_IDS = [
  "1001540373623087204",
  "1131603159740072097",
];

export const COOLDOWN_MS = 45_000;
export const BODYGUARD_COOLDOWN_MS = 100_000;
export const AMBIENT_GLOBAL_MS = 120_000;

export const QUIET_CHANNELS = new Set([
  KNOWN_CHANNELS["mod-log"],
  KNOWN_CHANNELS["bot-debug"],
  KNOWN_CHANNELS["devlog-vortex"],
  KNOWN_CHANNELS["progress-vortex"],
  KNOWN_CHANNELS["announcements-vortex"],
]);

export const REACTS = {
  yes: ["💜", "⚡", "👍", "🌀", "✅", "🫡", "👀"],
  no: ["💀", "😭", "📛", "🚫", "❌"],
  hype: ["🔥", "⚡", "💜", "✨", "🗿"],
  shrug: ["🤷", "🤷‍♂️", "😶"],
  crown: ["👑", "🫡", "💜"],
  staff: ["🛡️", "🫡", "⚡"],
  laugh: ["💀", "😭", "😂", "🤣"],
};

export function getProtectedOwnerIds() {
  return [...new Set([...FALLBACK_MASTER_IDS, ...config.ownerIds])];
}

export function isMasterUser(userId) {
  return config.ownerIds.includes(userId) || FALLBACK_MASTER_IDS.includes(userId);
}

/** @deprecated use isMasterUser */
export function isOwnerUser(userId) {
  return isMasterUser(userId);
}

export function isAdminUser(userId) {
  if (isMasterUser(userId)) return false;
  return config.adminIds.includes(userId);
}

export function isStaffUser(userId) {
  return isMasterUser(userId) || isAdminUser(userId);
}

/** Never nickname-trolled — masters, admins, bot owners list. */
export function isNicknameWhitelisted(userId) {
  return isStaffUser(userId);
}

/** Masters + admins — never bodyguard-meltdown, can ping owners freely. */
export function isProtectedFromBodyguard(userId) {
  return isStaffUser(userId);
}

export function getUserTier(userId) {
  if (isMasterUser(userId)) return TIER.MASTER;
  if (isAdminUser(userId)) return TIER.ADMIN;
  return TIER.MEMBER;
}

/** Bodyguard only fires for regular members pinging protected owners. */
export function shouldBodyguardPinger(pingerId, pingedOwnerId) {
  if (pingerId === pingedOwnerId) return false;
  if (isProtectedFromBodyguard(pingerId)) return false;
  return getProtectedOwnerIds().includes(pingedOwnerId);
}
