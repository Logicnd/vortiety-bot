/**
 * Discord mention helpers — ONLY verified snowflakes from the guild dump.
 * Never emit half-ids or model hallucinations like <@144>.
 */
import { loadGuildChannels, loadGuildMembers, loadGuildRoles } from "./memoryBank.js";
import { KNOWN_CHANNELS, KNOWN_ROLES } from "../../lib/guild-snapshot.js";

const SNOWFLAKE = /^\d{17,20}$/;

let memberIds = null;
let channelIds = null;
let roleIds = null;
let nameByUserId = null;

function refreshCaches() {
  const members = loadGuildMembers().members || [];
  const { channels = [], categories = [] } = loadGuildChannels();
  const roles = loadGuildRoles().roles || [];

  memberIds = new Set(members.map((m) => m.id).filter((id) => SNOWFLAKE.test(id)));
  nameByUserId = new Map(
    members.map((m) => [m.id, m.displayName || m.username || m.id]),
  );

  channelIds = new Set([
    ...Object.values(KNOWN_CHANNELS),
    ...channels.map((c) => c.id),
    ...categories.map((c) => c.id),
  ].filter((id) => SNOWFLAKE.test(id)));

  roleIds = new Set([
    ...Object.values(KNOWN_ROLES),
    ...roles.map((r) => r.id),
  ].filter((id) => SNOWFLAKE.test(id)));
}

function ensureCaches() {
  if (!memberIds || !channelIds || !roleIds) refreshCaches();
}

/** Call after guildMind scan so mention allowlists stay fresh. */
export function refreshMentionCaches() {
  refreshCaches();
}

export function isSnowflake(id) {
  return SNOWFLAKE.test(String(id || ""));
}

export function knownUserId(id) {
  ensureCaches();
  const s = String(id || "");
  return SNOWFLAKE.test(s) && memberIds.has(s) ? s : null;
}

export function knownChannelId(id) {
  ensureCaches();
  const s = String(id || "");
  return SNOWFLAKE.test(s) && channelIds.has(s) ? s : null;
}

export function knownRoleId(id) {
  ensureCaches();
  const s = String(id || "");
  return SNOWFLAKE.test(s) && roleIds.has(s) ? s : null;
}

export function displayNameFor(id) {
  ensureCaches();
  return nameByUserId?.get(String(id)) || null;
}

/** Channel mention — only if id is a real channel in dump/known map. */
export function ch(id) {
  const ok = knownChannelId(id);
  return ok ? `<#${ok}>` : null;
}

/**
 * User mention — ONLY verified member snowflakes.
 * Prefer names in chat; use this rarely.
 */
export function user(id) {
  const ok = knownUserId(id);
  return ok ? `<@${ok}>` : null;
}

/** Safe label: mention if known, else display name, else nothing. */
export function userLabel(id, fallbackName = null) {
  const mention = user(id);
  if (mention) return mention;
  if (fallbackName) return String(fallbackName);
  return displayNameFor(id) || "someone";
}

export function role(id) {
  const ok = knownRoleId(id);
  return ok ? `<@&${ok}>` : null;
}

export function prettyName(name) {
  return String(name || "").replace(/^[^a-zA-Z0-9]+/, "") || "channel";
}

/**
 * Strip hallucinated / unknown mentions from model or brain output.
 * Keeps only channel/user/role ids present in the guild dump.
 */
export function sanitizeOutgoingMentions(text, { allowUserIds = [] } = {}) {
  ensureCaches();
  const allowUsers = new Set(
    [...allowUserIds, ...memberIds].filter((id) => SNOWFLAKE.test(String(id))),
  );

  let out = String(text || "");

  // Nuke fake plaintext tags the model invents
  out = out.replace(/@unknown[_-]?user/gi, "someone");
  out = out.replace(/@user\b/gi, "someone");

  // User mentions
  out = out.replace(/<@!?(\d+)>/g, (_, id) => {
    if (allowUsers.has(id) && SNOWFLAKE.test(id)) return `<@${id}>`;
    return displayNameFor(id) || "someone";
  });

  // Role mentions
  out = out.replace(/<@&(\d+)>/g, (_, id) => {
    if (knownRoleId(id)) return `<@&${id}>`;
    return "that role";
  });

  // Channel mentions
  out = out.replace(/<#(\d+)>/g, (_, id) => {
    if (knownChannelId(id)) return `<#${id}>`;
    return "that channel";
  });

  // Collapse junk like "# · chat" leftovers if any
  out = out.replace(/#\s*·\s*/g, "#");

  return out.trim();
}

/** discord.js allowedMentions that cannot ping random people. */
export function safeAllowedMentions({ repliedUser = false, users = [] } = {}) {
  const ok = users.filter((id) => isSnowflake(id) && knownUserId(id));
  return {
    parse: [],
    users: ok,
    roles: [],
    repliedUser: !!repliedUser,
  };
}
