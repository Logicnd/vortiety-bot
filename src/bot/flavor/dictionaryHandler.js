import config from "../../config.js";
import { KNOWN_CHANNELS } from "../lib/guild-snapshot.js";
import { getUserTier, TIER, isStaffUser } from "./constants.js";
import { scanDictionary } from "./dictionary/matcher.js";
import { setLastTrigger } from "./state/userMemory.js";
import { tryDivert, tryEconomyDivert, tryInstallDivert } from "./divert.js";
import { tryKnowledgeAnswer, tryOpenChatAnswer } from "./knowledge/responder.js";
import {
  roll,
  humanRespond,
  safeReact,
  safeReply,
  onCooldown,
  pickReact,
  say,
  pickLine,
  contentLower,
  mentionsBot,
} from "./engine.js";
import { isQuirkRequest, isQuirkBundleWithoutPing } from "./speechQuirks/core/registry.js";
import { isAlphabetReciteRequest } from "./speechQuirks/modules/alphabetRecite.js";
import {
  SCAM,
  NITRO_SCAM,
  RETRO,
  CAPS,
  WHO,
  GUESTBOOK,
  THEME_GRIND,
  ADMIN_JOKE,
  LORE,
  ECONOMY,
  V07,
  GREET,
  SOCIAL_THANKS,
  SOCIAL_GG,
  SHOWCASE,
} from "./voice/index.js";

const HIGH_SCORE = 1.35;

function isQuirkInstruction(message) {
  const raw = String(message.content || "").replace(/<@[!&]?\d+>/g, "").trim();
  if (!raw) return false;
  if (isAlphabetReciteRequest(raw)) return true;
  if (isQuirkRequest(raw)) return true;
  if (isQuirkBundleWithoutPing(raw)) return true;
  if (mentionsBot(message) && /\b(please|can you|could you|you must|state|list|name|add|say|help me)\b/i.test(raw)) {
    return true;
  }
  return false;
}

/** Lexicon id → voice pool + behavior (roll = min chance; high score bypasses) */
const RESPONSE_MAP = {
  scam: { pool: SCAM, react: "no", cd: 50_000, roll: 0.92 },
  phish: { pool: SCAM, react: "no", cd: 55_000, roll: 0.95 },
  drama: { pool: ["cope", "ok", "moving on", "sure", "anyway"], react: "shrug", cd: 70_000, roll: 0.25 },
  retro: { pool: RETRO, react: null, cd: 40_000, roll: 0.38 },
  myth: { pool: LORE, react: "shrug", cd: 90_000, roll: 0.45 },
  economy: { pool: ECONOMY, react: "yes", cd: 55_000, roll: 0.45 },
  link: { pool: null, react: null, cd: 45_000, roll: 0, divertOnly: true, factual: true },
  extension: { pool: V07, react: "hype", cd: 50_000, roll: 0.35 },
  install: { pool: null, react: null, cd: 60_000, roll: 0, divertOnly: true, factual: true },
  greet: { pool: GREET, react: "yes", cd: 40_000, roll: 0.35 },
  social: { pool: null, react: "yes", cd: 35_000, roll: 0.28, social: true },
  laugh: { pool: null, react: "laugh", cd: 25_000, roll: 0.22, reactOnly: true },
  who: { pool: WHO, react: null, cd: 120_000, roll: 0.35, factual: true },
  adminJoke: { pool: ADMIN_JOKE, react: null, cd: 90_000, roll: 0.95 },
  caps: { pool: CAPS, react: "shrug", cd: 45_000, roll: 0.32 },
  bug: { pool: null, react: null, cd: 50_000, roll: 0, divertOnly: true, factual: true },
  suggest: { pool: null, react: null, cd: 55_000, roll: 0, divertOnly: true, factual: true },
};

const GUESTBOOK_RE = /\bguestbook\b/i;
const THEME_RE = /\b(legend|1200 vp|midnight theme|unpacked badge)\b/i;

function tierRollBoost(tier) {
  if (tier === TIER.MASTER) return 0;
  if (tier === TIER.ADMIN) return 0.15;
  return 0;
}

function shouldRespondRoll(hit, cfg, tier) {
  if (hit.score >= 2.5) return true;
  if (hit.score >= 1.85) return true;
  if (hit.hits?.length >= 3) return true;
  if (hit.meta?.question && hit.score >= HIGH_SCORE && cfg.factual) return true;
  if (hit.meta?.complaint && hit.score >= HIGH_SCORE) return true;
  const multiBoost = hit.hits?.length >= 2 ? 0.18 : 0;
  const chance = Math.min(0.98, cfg.roll + tierRollBoost(tier) + multiBoost + (hit.score > 2 ? 0.25 : hit.score > 1.5 ? 0.12 : 0));
  return roll(chance);
}

async function respondFromMap(message, hit, tier) {
  const cfg = RESPONSE_MAP[hit.id];
  if (!cfg || cfg.divertOnly) return false;
  if (hit.id === "who" && (mentionsBot(message) || isQuirkInstruction(message))) return false;
  if (hit.id === "caps" && isQuirkInstruction(message)) return false;
  if (!shouldRespondRoll(hit, cfg, tier)) return false;
  if (onCooldown(message.author.id, `dict:${hit.id}`, cfg.cd)) return false;

  setLastTrigger(message.author.id, hit.id);

  if (cfg.reactOnly) {
    await safeReact(message, pickReact(cfg.react || "laugh"));
    return true;
  }

  if (cfg.social) {
    const t = contentLower(message).trim();
    if (/^(gg+|ggs)$/i.test(t)) {
      await humanRespond(message, SOCIAL_GG, { reactOnlyChance: 0.4 });
      return true;
    }
    if (/^(thanks|ty|thank you|cheers|w)$/i.test(t)) {
      if (roll(0.4)) await humanRespond(message, SOCIAL_THANKS, { reactOnlyChance: 0.45 });
      else await safeReact(message, roll(0.5) ? "💜" : "🫡");
      return true;
    }
    if (t.split(/\s+/).length <= 4 && roll(0.35 + tierRollBoost(tier))) {
      await safeReact(message, pickReact("yes"));
      return true;
    }
    return false;
  }

  let pool = cfg.pool;
  if (hit.id === "phish") pool = [...SCAM, ...NITRO_SCAM];

  await humanRespond(message, pool, {
    reactKind: cfg.react,
    reactOnlyChance: hit.id === "retro" ? 0.35 : 0.2,
    silentChance: hit.id === "retro" ? 0.08 : 0.04,
  });
  return true;
}

/** Full dictionary pass — factual answers, divert, personality. Works without @ping. */
export async function handleDictionary(message) {
  const raw = String(message.content || "").trim();
  if (isQuirkInstruction(message)) return false;
  if (isAlphabetReciteRequest(raw)) return false;
  if (isQuirkRequest(raw)) return false;
  if (isQuirkBundleWithoutPing(raw)) return false;
  if (mentionsBot(message) && /\b(please|can you|could you|pls)\b/i.test(raw)) return false;

  const tier = getUserTier(message.author.id);
  const isMaster = tier === TIER.MASTER;
  const isStaff = isStaffUser(message.author.id);
  const scan = scanDictionary(message, { isMaster, isStaff, tier });
  const { normalized, results, top } = scan;

  // 1) Accurate knowledge answers (questions/complaints/high confidence)
  if (await tryOpenChatAnswer(message, scan)) return true;
  if (await tryKnowledgeAnswer(message, scan)) return true;

  // 2) Channel divert (members mostly; staff get softer rolls in divert.js)
  if (tier === TIER.MEMBER) {
    for (const hit of results.slice(0, 5)) {
      if (await tryInstallDivert(message, hit)) return true;
      if (await tryDivert(message, hit)) return true;
    }
    if (await tryEconomyDivert(message, normalized)) return true;
  } else if (tier === TIER.ADMIN) {
    // staff: only divert on strong wrong-channel signals
    for (const hit of results.slice(0, 2)) {
      if (hit.score >= 1.6 && (await tryDivert(message, hit, { staff: true }))) return true;
    }
  }

  if (GUESTBOOK_RE.test(normalized) && roll(0.42 + tierRollBoost(tier))) {
    if (!onCooldown(message.author.id, "dict:guestbook", 45_000)) {
      setLastTrigger(message.author.id, "guestbook");
      await humanRespond(message, GUESTBOOK, { reactOnlyChance: 0.3 });
      return true;
    }
  }

  if (THEME_RE.test(normalized) && !onCooldown(message.author.id, "dict:theme", 60_000)) {
    if (await tryKnowledgeAnswer(message, { ...scan, top: { ...top, id: "theme", score: 2, meta: { question: true } } })) {
      return true;
    }
    setLastTrigger(message.author.id, "theme");
    await humanRespond(message, THEME_GRIND);
    return true;
  }

  if (tier === TIER.MEMBER && roll(0.006) && !onCooldown(message.author.id, "dict:lore", 240_000)) {
    await say(message, pickLine(message.author.id, LORE), { ping: false });
    return true;
  }

  if (
    (message.channelId === KNOWN_CHANNELS.showcase ||
      message.channel.parentId === KNOWN_CHANNELS.showcase) &&
    message.attachments.size > 0 &&
    roll(0.38) &&
    !onCooldown(message.author.id, "dict:flex", 40_000)
  ) {
    if (roll(0.5)) await safeReact(message, pickReact("hype"));
    else await safeReply(message, { content: pickLine(message.author.id, SHOWCASE) });
    return true;
  }

  // 3) Personality map — any tier, no @ required
  if (top) {
    if (await respondFromMap(message, top, tier)) return true;
  }

  for (const hit of results.slice(1, 6)) {
    if (!top || hit.score < top.score * 0.82) continue;
    if (roll(0.35 + tierRollBoost(tier)) && (await respondFromMap(message, hit, tier))) return true;
  }

  if (/playvortex\.io/i.test(message.content) && roll(0.38) && !onCooldown(message.author.id, "dict:pv", 40_000)) {
    if (roll(0.45)) await safeReact(message, "⚡");
    else await safeReply(message, { content: "playvortex + vortex07 extension. chrome. you know the drill" });
    return true;
  }

  if (
    /\b(vertexcoin|vertex coin|vertex)\b/i.test(normalized) &&
    roll(0.28 + tierRollBoost(tier)) &&
    !onCooldown(message.author.id, "dict:vp", 35_000)
  ) {
    await safeReact(message, config.emojis.vertexCoin || "💜");
    return true;
  }

  if (/\bvp\b/i.test(normalized) && normalized.length < 100 && roll(0.22) && !onCooldown(message.author.id, "dict:vp-short", 40_000)) {
    if (/\b(how|what|get|earn|daily)\b/i.test(normalized)) {
      return tryKnowledgeAnswer(message, {
        ...scan,
        top: { id: "economy", score: 1.9, meta: { question: true } },
      });
    }
    await safeReact(message, config.emojis.vertexCoin || "💜");
    return true;
  }

  return false;
}

export { scanDictionary };
