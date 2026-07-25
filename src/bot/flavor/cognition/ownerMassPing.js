/**
 * Owner-only mass / role pings.
 * OWNER_IDS (+ fallback masters) can: ping everyone, here, or any role.
 * Everyone else gets refused — ask the owners.
 */
import { pickFlavor } from "../../utils/flair.js";
import { isMasterUser, getProtectedOwnerIds } from "../constants.js";
import { mentionsBot, onCooldown, safeReply, humanDelay } from "../engine.js";
import { sleep as flairSleep } from "../../utils/flair.js";
import { loadGuildRoles } from "./memoryBank.js";
import { KNOWN_ROLES } from "../../lib/guild-snapshot.js";
import { logger } from "../../../utils/logger.js";
import { isElevatedUser, consumeProxyUse, getProxyGrant } from "./ownerProxy.js";

const PING_VERB =
  /\b(ping|mention|tag|summon|page|alert|notify)\b/i;

function stripMentions(text) {
  return String(text || "")
    .replace(/<@[!&]?\d+>/g, " ")
    .replace(/<#\d+>/g, " ")
    .replace(/@everyone/gi, " everyone ")
    .replace(/@here/gi, " here ")
    .trim();
}

function isPingRequest(text) {
  const t = stripMentions(text);
  if (!t) return false;
  if (!PING_VERB.test(t) && !/\b(@everyone|@here)\b/i.test(text)) return false;

  // Must look like a ping request, not "ping me later" alone without target
  if (
    /\b(everyone|here|all|@everyone|@here)\b/i.test(t) ||
    /<@&\d{17,20}>/.test(text) ||
    /\b(role|admins?|owners?|mods?|moderators?|devs?|members?|staff|linked|vortality|bot)\b/i.test(t)
  ) {
    return true;
  }

  // "ping Owner" / "ping the admin role"
  if (PING_VERB.test(t) && t.split(/\s+/).length <= 8) {
    const after = t.replace(PING_VERB, "").replace(/\b(the|a|an|role|pls|please|fr|rn)\b/gi, " ").trim();
    if (after.length >= 2) return true;
  }

  return false;
}

function resolveTarget(message, text) {
  const raw = String(message.content || "");
  const t = stripMentions(text).toLowerCase();

  if (/\b(@?everyone|all members|whole server|the server|everybody|all of you)\b/i.test(raw) ||
      /\b(everyone|everybody|all members|whole server)\b/i.test(t)) {
    return { kind: "everyone" };
  }

  if (/\b@?here\b/i.test(raw) || /\bhere\b/i.test(t) && /\b(ping|mention|tag|alert)\b/i.test(t)) {
    // "ping here" — not "is anyone here" without ping verb already gated
    if (/\b(ping|mention|tag|alert|notify)\s+here\b/i.test(t) || /\b@here\b/i.test(raw)) {
      return { kind: "here" };
    }
  }

  const roleMention = raw.match(/<@&(\d{17,20})>/);
  if (roleMention) {
    return { kind: "role", id: roleMention[1] };
  }

  // Pull role name after verb
  let name = t
    .replace(PING_VERB, " ")
    .replace(/\b(the|a|an|role|pls|please|fr|rn|real quick|quick|now|for me)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

  // aliases
  const aliases = {
    owners: "Owner",
    owner: "Owner",
    admins: "Admin",
    admin: "Admin",
    mods: "Moderator",
    mod: "Moderator",
    moderators: "Moderator",
    moderator: "Moderator",
    devs: "Dev",
    dev: "Dev",
    developers: "Dev",
    members: "Member",
    member: "Member",
    linked: "Linked",
    staff: "Admin",
    bots: "Bot",
    bot: "Bot",
    vortality: "Vortality",
  };

  if (aliases[name]) name = aliases[name].toLowerCase();

  // Known role ids from snapshot
  const knownMap = {
    owner: KNOWN_ROLES.owner,
    admin: KNOWN_ROLES.admin,
    moderator: KNOWN_ROLES.moderator,
    mod: KNOWN_ROLES.moderator,
    dev: KNOWN_ROLES.dev,
    member: KNOWN_ROLES.member,
    linked: KNOWN_ROLES.linked,
    bot: KNOWN_ROLES.bot,
    vortality: KNOWN_ROLES.vortality,
  };
  if (knownMap[name]) {
    return { kind: "role", id: knownMap[name], name };
  }

  const roles = loadGuildRoles().roles || [];
  // also live guild cache
  const live = message.guild?.roles?.cache
    ? [...message.guild.roles.cache.values()].map((r) => ({
        id: r.id,
        name: r.name,
      }))
    : [];

  const pool = [...roles, ...live];
  const exact = pool.find((r) => r.name?.toLowerCase() === name);
  if (exact) return { kind: "role", id: exact.id, name: exact.name };

  const partial = pool.find(
    (r) => r.name && name && (r.name.toLowerCase().includes(name) || name.includes(r.name.toLowerCase())),
  );
  if (partial) return { kind: "role", id: partial.id, name: partial.name };

  return { kind: "unknown", query: name };
}

function refuseLine() {
  return pickFlavor([
    "nah — only owners (or someone they proxy) can make me ping roles / everyone. ask them",
    "can't do mass pings for you. hit up an owner",
    "role pings are owner-only. go ask the owners",
    "denied. owners control the ping button, not you",
  ]);
}

function ownerAck(target) {
  if (target.kind === "everyone") {
    return pickFlavor(["on it", "firing @everyone", "bet — waking the server"]);
  }
  if (target.kind === "here") {
    return pickFlavor(["pinging @here", "on it", "tagging online folks"]);
  }
  return pickFlavor(["on it", "firing that role ping", "bet"]);
}

/**
 * @returns {Promise<boolean>}
 */
export async function tryOwnerMassPing(message) {
  if (!message.guild || message.author.bot) return false;

  const text = String(message.content || "").trim();
  if (!isPingRequest(text)) return false;

  const elevated = isElevatedUser(message.author.id);
  const isOwner = isMasterUser(message.author.id);

  // Optional: require @bot / reply for non-obvious cases — owners/proxy can just say "ping everyone"
  const engaged =
    mentionsBot(message) ||
    message.mentions?.repliedUser?.id === message.client.user?.id ||
    elevated;

  if (!engaged && !/\b(ping|mention)\s+(@?everyone|@?here|everyone|here)\b/i.test(text)) {
    // "ping admin" in chat without @bot — still catch for refuse/allow
    if (!PING_VERB.test(text)) return false;
  }

  // Non-elevated: refuse (don't actually ping)
  if (!elevated) {
    if (onCooldown(message.author.id, "massping-deny", 20_000)) return true;
    await flairSleep(humanDelay() * 0.15);
    await safeReply(message, {
      content: refuseLine(),
      flavorMode: "none",
      allowedMentions: { parse: [], repliedUser: true },
    });
    return true;
  }

  if (onCooldown(message.author.id, "massping-elevated", 8_000)) {
    await safeReply(message, {
      content: "slow down on the pings a sec",
      flavorMode: "none",
      allowedMentions: { parse: [], repliedUser: true },
    });
    return true;
  }

  const target = resolveTarget(message, text);

  if (target.kind === "unknown") {
    await safeReply(message, {
      content: pickFlavor([
        `don't know a role called "${target.query || "?"}" — try everyone / here / admin / owner / mod / member`,
        `no role match for "${target.query}". dump has the real role names`,
      ]),
      flavorMode: "none",
      allowedMentions: { parse: [], repliedUser: true },
    });
    return true;
  }

  // Optional custom text after the ping target
  let extra = stripMentions(text)
    .replace(PING_VERB, " ")
    .replace(/\b(@?everyone|@?here|everyone|everybody|here|all members|whole server)\b/gi, " ")
    .replace(/\b(the|a|an|role|pls|please|fr|rn)\b/gi, " ")
    .trim();

  if (target.kind === "role" && target.name) {
    extra = extra.replace(new RegExp(`\\b${target.name}\\b`, "ig"), " ").trim();
  }
  // strip known aliases leftovers
  extra = extra
    .replace(/\b(owners?|admins?|mods?|moderators?|devs?|members?|linked|staff|bots?|vortality)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

  let content = "";
  /** @type {import('discord.js').MessageMentionOptions} */
  let allowedMentions = { parse: [], users: [], roles: [], repliedUser: false };

  if (target.kind === "everyone") {
    content = extra ? `@everyone ${extra}` : "@everyone";
    allowedMentions = { parse: ["everyone"], users: [], roles: [], repliedUser: false };
  } else if (target.kind === "here") {
    content = extra ? `@here ${extra}` : "@here";
    allowedMentions = { parse: ["everyone"], users: [], roles: [], repliedUser: false };
  } else {
    content = extra ? `<@&${target.id}> ${extra}` : `<@&${target.id}>`;
    allowedMentions = { parse: [], users: [], roles: [target.id], repliedUser: false };
  }

  try {
    // Quiet ack to owner (no pings), then fire the real ping in-channel
    await message.reply({
      content: ownerAck(target),
      allowedMentions: { parse: [], repliedUser: true },
    }).catch(() => null);

    await message.channel.send({ content, allowedMentions });
    if (!isOwner) {
      consumeProxyUse(message.author.id);
      const left = getProxyGrant(message.author.id);
      if (!left) {
        await message.channel
          .send({
            content: "proxy ran out — ask an owner if you need more",
            allowedMentions: { parse: [] },
          })
          .catch(() => null);
      }
    }
    logger.info(
      `ownerMassPing · ${message.author.tag} → ${target.kind}${target.id ? ` ${target.id}` : ""} · elevated=${elevated} · owners ${getProtectedOwnerIds().join(",")}`,
    );
  } catch (error) {
    logger.warn("ownerMassPing failed", error?.message || error);
    await safeReply(message, {
      content:
        "couldn't fire that ping — check I can **Mention @everyone** / the role in this channel",
      flavorMode: "none",
      allowedMentions: { parse: [], repliedUser: true },
    });
  }

  return true;
}
