import { KNOWN_CHANNELS } from "../lib/guild-snapshot.js";
import {
  DIVERT_TARGETS,
  DIVERT_ROUTES,
  isWrongChannelForRoute,
  channelMention,
  channelKeyFromId,
} from "./dictionary/routes.js";
import {
  DIVERT_HELP,
  DIVERT_SUGGEST,
  DIVERT_SHOWCASE,
  DIVERT_ECONOMY,
  DIVERT_COMMANDS,
  DIVERT_LEAKS,
  DIVERT_UPDATES,
  DIVERT_START,
  DIVERT_CHAT,
  DIVERT_GENERIC,
  DIVERT_SASS,
  INSTALL_HELP,
} from "./voice/divert-index.js";
import { roll, humanRespond, safeReact, pickReact, pickLine, onCooldown } from "./engine.js";
import { getMood } from "./state/mood.js";
import { setLastTrigger } from "./state/userMemory.js";

const POOLS = {
  help: [...DIVERT_HELP, ...INSTALL_HELP],
  suggestions: DIVERT_SUGGEST,
  showcase: DIVERT_SHOWCASE,
  economy: DIVERT_ECONOMY,
  commands: DIVERT_COMMANDS,
  leaks: DIVERT_LEAKS,
  updates: DIVERT_UPDATES,
  "start-here": DIVERT_START,
  chat: DIVERT_CHAT,
  rules: DIVERT_START,
};

function pickDivertPool(targetKey, mood, staff = false) {
  const base = POOLS[targetKey] || DIVERT_GENERIC;
  if (staff) return base;
  if (mood === "unhinged" && roll(0.35)) return [...DIVERT_SASS, ...base];
  if (mood === "grumpy" && roll(0.25)) return [...DIVERT_SASS, ...base];
  if (roll(0.2)) return [...DIVERT_GENERIC, ...base];
  return base;
}

function fillChannel(line, targetKey) {
  return line.replaceAll("{channel}", channelMention(targetKey));
}

/**
 * Fun channel redirect — only when user is clearly in the wrong place.
 * @returns {Promise<boolean>}
 */
export async function tryDivert(message, scanHit, opts = {}) {
  const { staff = false } = opts;
  if (!scanHit?.id) return false;

  const route = DIVERT_ROUTES.find((r) => r.lexiconId === scanHit.id);
  if (!route) {
    const divertKey = scanHit.lex?.divert;
    if (!divertKey) return false;
    const targetKey = divertKey;
    if (message.channelId === DIVERT_TARGETS[targetKey]?.channelId) return false;
    return fireDivert(message, targetKey, scanHit.id, staff);
  }

  if (!isWrongChannelForRoute(route, message.channelId)) return false;

  const targetKey = route.target;
  if (message.channelId === DIVERT_TARGETS[targetKey]?.channelId) return false;

  return fireDivert(message, targetKey, scanHit.id, staff);
}

const LINK_RETIRED = [
  "/link is retired — Vortex07 extension settings on playvortex.io handle session stuff",
  "no more link codes. ask me about roles/channels or hit {channel} for /help",
  "auth link flow scrapped. {channel} for commands, or just talk to me",
];

async function fireDivert(message, targetKey, triggerId, staff = false) {
  const userId = message.author.id;
  const cdKey = `divert:${targetKey}`;

  // Link divert mostly retired — rare nudge only
  if (triggerId === "link" && !roll(staff ? 0.15 : 0.12)) return false;

  const baseRoll = scanHitRoll(triggerId);
  if (!roll(staff ? baseRoll * 0.45 : baseRoll)) return false;
  if (onCooldown(userId, cdKey, staff ? 90_000 : 65_000)) return false;

  setLastTrigger(userId, `divert:${triggerId}`);

  const mood = getMood();
  let pool =
    triggerId === "link"
      ? LINK_RETIRED
      : pickDivertPool(targetKey, mood, staff);
  const line = fillChannel(pickLine(userId, pool), targetKey);

  if (roll(0.45)) await safeReact(message, pickReact(staff ? "staff" : roll(0.3) ? "shrug" : "yes"));

  await humanRespond(message, [line], {
    reactOnlyChance: 0.12,
    silentChance: 0.04,
    noReplyChance: 0.05,
  });

  return true;
}

function scanHitRoll(triggerId) {
  switch (triggerId) {
    case "bug":
    case "install":
      return 0.58;
    case "link":
      return 0.12;
    case "suggest":
    case "showcase":
      return 0.52;
    case "economy":
      return 0.38;
    case "leak":
    case "updates":
      return 0.42;
    case "rules":
      return 0.45;
    case "rant":
      return 0.28;
    default:
      return 0.4;
  }
}

/** Economy deep talk in chat — nudge even without question mark. */
export async function tryEconomyDivert(message, normalized) {
  if (message.channelId === KNOWN_CHANNELS.economy) return false;
  if (message.channelId === KNOWN_CHANNELS.commands) return false;

  const econHeavy =
    /\b(daily streak|1200 vp|midnight theme|legend frame|shop item|vertex coin economy)\b/i.test(
      normalized,
    );
  if (!econHeavy || !roll(0.35)) return false;

  return fireDivert(message, "economy", "economy");
}

/** Install questions → help channel. */
export async function tryInstallDivert(message, scanHit) {
  if (scanHit?.id !== "install") return false;
  if (message.channelId === KNOWN_CHANNELS.help) return false;
  return fireDivert(message, "help", "install");
}

export { channelKeyFromId, DIVERT_TARGETS };
