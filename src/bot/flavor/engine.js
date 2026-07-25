import { logger } from "../../utils/logger.js";
import { pickFlavor, sleep } from "../utils/flair.js";
import { COOLDOWN_MS, REACTS } from "./constants.js";
import { moodModifiers } from "./state/mood.js";
import { pickNonRepeat } from "./state/userMemory.js";
import { flavorText } from "./speechQuirks/index.js";
import { weaveMemoryReply } from "./memory/cookery.js";

const cooldowns = new Map();

export function cooldownRemaining(userId, kind) {
  return Math.max(0, (cooldowns.get(`${userId}:${kind}`) || 0) - Date.now());
}

export function armCooldown(userId, kind, ms) {
  cooldowns.set(`${userId}:${kind}`, Date.now() + ms);
  if (cooldowns.size > 500) {
    const now = Date.now();
    for (const [k, v] of cooldowns) if (v < now) cooldowns.delete(k);
  }
}

export function onCooldown(userId, kind, ms = COOLDOWN_MS) {
  if (cooldownRemaining(userId, kind) > 0) return true;
  armCooldown(userId, kind, ms);
  return false;
}

export function roll(n) {
  return Math.random() < n;
}

export function pickReact(kind) {
  return pickFlavor(REACTS[kind] || REACTS.yes);
}

export function fillOwner(line, ownerId) {
  return line.replaceAll("{owner}", `<@${ownerId}>`);
}

export function fillName(line, name) {
  return String(line || "").replaceAll("{name}", name || "chat");
}

export function contentLower(message) {
  return String(message.content || "").toLowerCase();
}

export function humanDelay() {
  return 400 + Math.floor(Math.random() * 2200);
}

export async function safeReply(message, payload) {
  try {
    const skipFlavor = payload?.skipFlavor;
    const flavorMode = payload?.flavorMode || "natural";
    const content =
      typeof payload?.content === "string"
        ? skipFlavor
          ? payload.content
          : flavorText(payload.content, 2000, { mode: flavorMode })
        : payload?.content;
    if (typeof content === "string" && !content.trim()) return null;
    const { skipFlavor: _sf, flavorMode: _fm, ...rest } = payload || {};
    return await message.reply({
      ...rest,
      content,
      allowedMentions: { repliedUser: true, users: [message.author.id] },
    });
  } catch (error) {
    logger.warn("flavor reply failed", error);
    return null;
  }
}

export async function safeReact(message, emoji) {
  try {
    await message.react(emoji);
  } catch {
    /* noop */
  }
}

export async function say(message, text, { ping = true, skipFlavor = false, flavorMode = "natural" } = {}) {
  const payload = {
    content: skipFlavor ? text : flavorText(text, 2000, { mode: flavorMode }),
  };
  if (!ping) payload.allowedMentions = { parse: [] };
  try {
    if (message.channel?.isTextBased?.()) {
      return await message.channel.send(payload);
    }
  } catch {
    /* noop */
  }
  return null;
}

export function pickLine(userId, pool) {
  return pickNonRepeat(userId, pool, pickFlavor);
}

/** Sometimes shut up, sometimes react only, sometimes talk. */
export async function humanRespond(message, lines, opts = {}) {
  const mood = moodModifiers();
  const {
    reactKind = null,
    silentChance = mood.silentChance,
    reactOnlyChance = mood.reactOnlyChance,
    noReplyChance = 0.1,
  } = opts;

  if (roll(silentChance)) return;
  if (reactKind && roll(0.65)) await safeReact(message, pickReact(reactKind));
  if (roll(reactOnlyChance)) return;
  if (roll(noReplyChance)) return;

  let line =
    typeof lines === "function"
      ? lines()
      : pickLine(message.author.id, lines);
  if (!line) return;

  const name = message.member?.displayName || message.author.username;
  line = fillName(line, name);
  if (opts.weaveMemory !== false && roll(0.35)) {
    line = weaveMemoryReply(message.author.id, name, line);
  }

  await sleep(humanDelay() * 0.3);
  await safeReply(message, { content: line.slice(0, 2000) });
}

export function isAllCaps(text) {
  const letters = text.replace(/[^a-zA-Z]/g, "");
  return letters.length >= 10 && letters === letters.toUpperCase();
}

export function mentionsBot(message) {
  return message.mentions.users.has(message.client.user.id);
}

export function getPingedProtectedOwner(message, protectedIds) {
  for (const id of protectedIds) {
    if (message.mentions.users.has(id)) return id;
  }
  return null;
}

export function hourBucket() {
  const h = new Date().getHours();
  if (h >= 5 && h < 12) return "morning";
  if (h >= 12 && h < 17) return "afternoon";
  if (h >= 17 && h < 22) return "evening";
  return "night";
}

export function isWeekend() {
  const d = new Date().getDay();
  return d === 0 || d === 6;
}
