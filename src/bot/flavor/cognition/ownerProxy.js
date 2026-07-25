/**
 * Owner → temporary proxy authority.
 * Owners can let a member control the bot for N messages or until restart.
 * Proxy users get elevated rights (mass pings, "say …", etc.).
 */
import { pickFlavor } from "../../utils/flair.js";
import { isMasterUser } from "../constants.js";
import { mentionsBot, onCooldown, safeReply, humanDelay } from "../engine.js";
import { sleep as flairSleep } from "../../utils/flair.js";
import { logger } from "../../../utils/logger.js";
import { displayNameFor, isSnowflake } from "./mentions.js";
import { readJsonFile, writeJsonFile } from "./persist.js";

const PROXY_FILE = "proxy-grants.json";

/** @type {Map<string, { remaining: number|null, grantedBy: string, at: number, name: string|null }>} */
const grants = new Map();

function persistGrants() {
  const obj = Object.fromEntries(grants.entries());
  writeJsonFile(PROXY_FILE, { grants: obj, savedAt: new Date().toISOString() });
}

function loadGrantsFromDisk() {
  const data = readJsonFile(PROXY_FILE, null);
  if (!data?.grants) return;
  for (const [id, g] of Object.entries(data.grants)) {
    if (!isSnowflake(id) || !g) continue;
    grants.set(id, {
      remaining: g.remaining === undefined ? null : g.remaining,
      grantedBy: g.grantedBy || null,
      at: g.at || Date.now(),
      name: g.name || null,
    });
  }
  logger.info(`ownerProxy loaded ${grants.size} grant(s) from disk`);
}

loadGrantsFromDisk();

const GRANT_RE =
  /\b(obey|listen(?:\s+to)?|trust|authorize|allow|let|proxy|follow|control)\b/i;
const REVOKE_RE =
  /\b(stop\s+obeying|revoke|untrust|unlist|remove\s+proxy|stop\s+listening(?:\s+to)?|end\s+proxy|kick\s+proxy)\b/i;
const LIST_RE = /\b(list\s+prox(y|ies)|who'?s?\s+proxy|proxy\s+list|show\s+prox(y|ies))\b/i;

function extractTargetId(message, text) {
  const mention = String(message.content || "").match(/<@!?(\d{17,20})>/);
  if (mention) return mention[1];

  const bare = String(text || "").match(/\b(\d{17,20})\b/);
  if (bare) return bare[1];

  return null;
}

function parseDuration(text) {
  const t = String(text || "").toLowerCase();

  if (/\b(until\s+restart|till\s+restart|until\s+reboot|no\s*limit|forever|until\s+i\s+say)\b/i.test(t)) {
    return { remaining: null, label: "until restart" };
  }

  const m =
    t.match(/\b(?:for\s+)?(\d{1,4})\s*(messages?|msgs?|times?|commands?)\b/i) ||
    t.match(/\b(\d{1,4})\s*(messages?|msgs?|times?)\b/i);

  if (m) {
    const n = Math.max(1, Math.min(500, Number(m[1])));
    return { remaining: n, label: `${n} message${n === 1 ? "" : "s"}` };
  }

  // default: until restart if they said obey/listen without a count
  return { remaining: null, label: "until restart" };
}

export function isElevatedUser(userId) {
  if (isMasterUser(userId)) return true;
  const g = grants.get(userId);
  if (!g) return false;
  if (g.remaining === null) return true;
  return g.remaining > 0;
}

export function getProxyGrant(userId) {
  return grants.get(userId) || null;
}

export function listProxyGrants() {
  return [...grants.entries()].map(([id, g]) => ({
    id,
    remaining: g.remaining,
    grantedBy: g.grantedBy,
    name: g.name,
    at: g.at,
  }));
}

/** Spend one proxy charge after a successful elevated action (not for real owners). */
export function consumeProxyUse(userId) {
  if (isMasterUser(userId)) return;
  const g = grants.get(userId);
  if (!g) return;
  if (g.remaining === null) return; // until restart
  g.remaining -= 1;
  logger.info(`ownerProxy consume · ${userId} → ${g.remaining} left`);
  if (g.remaining <= 0) {
    grants.delete(userId);
    logger.info(`ownerProxy expired · ${userId}`);
  }
  persistGrants();
}

export function grantProxy(targetId, grantedBy, duration, name) {
  grants.set(targetId, {
    remaining: duration.remaining,
    grantedBy,
    at: Date.now(),
    name: name || displayNameFor(targetId) || null,
  });
  persistGrants();
}

export function revokeProxy(targetId) {
  const ok = grants.delete(targetId);
  if (ok) persistGrants();
  return ok;
}

export function clearAllProxies() {
  grants.clear();
  persistGrants();
}

/**
 * Owner grant / revoke / list — and proxy "say" commands.
 * @returns {Promise<boolean>}
 */
export async function tryOwnerProxyControl(message) {
  if (!message.guild || message.author.bot) return false;
  const text = String(message.content || "").trim();
  if (!text) return false;

  const authorId = message.author.id;
  const isOwner = isMasterUser(authorId);
  const elevated = isElevatedUser(authorId);

  // ── Owner: list ─────────────────────────────────────────
  if (isOwner && LIST_RE.test(text)) {
    const rows = listProxyGrants();
    const body = rows.length
      ? rows
          .map((r) => {
            const left = r.remaining === null ? "until restart" : `${r.remaining} left`;
            return `• <@${r.id}> (${r.name || "user"}) — ${left}`;
          })
          .join("\n")
      : "nobody on proxy right now";
    await safeReply(message, {
      content: `**proxy list**\n${body}`,
      flavorMode: "none",
      allowedMentions: { parse: [], users: [], repliedUser: true },
    });
    return true;
  }

  // ── Owner: revoke ───────────────────────────────────────
  if (isOwner && REVOKE_RE.test(text)) {
    const targetId = extractTargetId(message, text);
    if (!targetId) {
      // revoke all
      if (/\b(all|everyone|every)\b/i.test(text)) {
        clearAllProxies();
        await safeReply(message, {
          content: "cleared every proxy grant",
          flavorMode: "none",
          allowedMentions: { parse: [], repliedUser: true },
        });
        return true;
      }
      await safeReply(message, {
        content: "revoke who? ping them or drop a user id",
        flavorMode: "none",
        allowedMentions: { parse: [], repliedUser: true },
      });
      return true;
    }
    const ok = revokeProxy(targetId);
    await safeReply(message, {
      content: ok
        ? `revoked proxy for <@${targetId}>`
        : `<@${targetId}> wasn't on proxy`,
      flavorMode: "none",
      allowedMentions: { parse: [], users: [targetId], repliedUser: true },
    });
    return true;
  }

  // ── Owner: grant ────────────────────────────────────────
  if (isOwner && GRANT_RE.test(text)) {
    // Avoid eating "let me know" etc. — need a target id
    const targetId = extractTargetId(message, text);
    if (!targetId || !isSnowflake(targetId)) {
      // only hard-fail if it looks like an obey/listen command with control vibes
      if (/\b(obey|listen\s+to|trust|authorize|proxy|follow|control)\b/i.test(text)) {
        await safeReply(message, {
          content: pickFlavor([
            "who? ping a member or paste their user id — e.g. `obey @user for 10 messages` or `listen to 123… until restart`",
            "need a user ping or id. example: `obey @them for 5 messages`",
          ]),
          flavorMode: "none",
          allowedMentions: { parse: [], repliedUser: true },
        });
        return true;
      }
      return false;
    }

    if (isMasterUser(targetId)) {
      await safeReply(message, {
        content: "they're already an owner — no proxy needed",
        flavorMode: "none",
        allowedMentions: { parse: [], repliedUser: true },
      });
      return true;
    }

    const duration = parseDuration(text);
    const member = await message.guild.members.fetch(targetId).catch(() => null);
    const name = member?.displayName || displayNameFor(targetId) || null;
    grantProxy(targetId, authorId, duration, name);

    logger.info(
      `ownerProxy grant · ${targetId} by ${authorId} · ${duration.label}`,
    );

    await safeReply(message, {
      content: pickFlavor([
        `bet — <@${targetId}> can boss me around for **${duration.label}**. they can ping roles / everyone / tell me to say stuff`,
        `proxy on for <@${targetId}> (${duration.label}). I'll do what they say until it runs out`,
        `<@${targetId}> unlocked — **${duration.label}**. \`ping everyone\`, \`say hi\`, etc.`,
      ]),
      flavorMode: "none",
      allowedMentions: { parse: [], users: [targetId], repliedUser: true },
    });
    return true;
  }

  // ── Elevated (owner or proxy): say / speak ──────────────
  if (elevated) {
    const sayMatch = text.match(
      /^(?:<@!?&\d+>\s*)?(?:please\s+)?(?:say|send|type|write|announce)\s+([\s\S]+)$/i,
    );
    // also "@bot say hello"
    const stripped = text.replace(/<@[!&]?\d+>/g, "").trim();
    const sayMatch2 = stripped.match(
      /^(?:please\s+)?(?:say|send|type|write|announce)\s+([\s\S]+)$/i,
    );
    const payload = (sayMatch || sayMatch2)?.[1]?.trim();

    if (payload && (mentionsBot(message) || sayMatch || isOwner || getProxyGrant(authorId))) {
      // Don't let proxy smuggle @everyone through say — mass ping module handles that
      const clean = payload
        .replace(/@everyone/gi, "everyone")
        .replace(/@here/gi, "here")
        .slice(0, 1800);

      if (!clean) return false;

      try {
        await message.channel.send({
          content: clean,
          allowedMentions: { parse: [], users: [], roles: [] },
        });
        if (!isOwner) consumeProxyUse(authorId);
        await flairSleep(200);
        if (mentionsBot(message) || message.reference) {
          await message.react("✅").catch(() => null);
        }
        return true;
      } catch (error) {
        logger.warn("proxy say failed", error?.message || error);
      }
    }
  }

  // Non-owner trying to grant — soft refuse if clear
  if (!isOwner && GRANT_RE.test(text) && extractTargetId(message, text)) {
    if (onCooldown(authorId, "proxy-deny", 25_000)) return true;
    await safeReply(message, {
      content: "only owners can hand out proxy control. ask them",
      flavorMode: "none",
      allowedMentions: { parse: [], repliedUser: true },
    });
    return true;
  }

  return false;
}
