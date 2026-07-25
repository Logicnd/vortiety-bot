import { getAllSessions } from "../../../utils/sessionStorage.js";
import { FACTS, INTENT_FACTS } from "./facts.js";
import { pickNonRepeat } from "../state/userMemory.js";
import { pickFlavor } from "../../utils/flair.js";
import { isQuestion, isComplaint, isRealBugReport, isVent } from "../dictionary/normalize.js";
import { onCooldown, safeReply, roll, humanDelay } from "../engine.js";
import { sleep as flairSleep } from "../../utils/flair.js";
import { getUserTier, TIER } from "../constants.js";
import { weaveMemoryReply } from "../memory/cookery.js";

const HIGH_CONFIDENCE = 1.55;
const AUTO_ANSWER = 2.05;

function pickFact(userId, keys) {
  const pool = Array.isArray(keys) && typeof keys[0] === "string" && !FACTS[keys[0]]
    ? keys
    : keys.flatMap((k) => FACTS[k] || []);
  if (!pool.length) return null;
  return pickNonRepeat(userId, pool, pickFlavor);
}

function staffPrefix(tier) {
  if (tier === TIER.ADMIN) return roll(0.4) ? "admin pass — " : "staff — ";
  return "";
}

function isIdentityAsk(normalized) {
  return /\b(who are you|what are you|what is vortality|what's vortality|whats vortality|introduce yourself)\b/i.test(
    normalized,
  );
}

/**
 * Factual answer when dictionary confidence is high — no random wrong lore.
 * @returns {Promise<boolean>}
 */
export async function tryKnowledgeAnswer(message, scan) {
  const { normalized, top } = scan;
  if (!top) return false;

  // Never dump identity /link essays on weak pings — cognitive brain owns that
  if (top.id === "botPing") return false;
  if (top.id === "who" && !isIdentityAsk(normalized) && !/\b(owner|admin|staff|who made|who built)\b/i.test(normalized)) {
    return false;
  }

  const tier = getUserTier(message.author.id);
  const isStaff = tier === TIER.MASTER || tier === TIER.ADMIN;
  const question = top.meta?.question || isQuestion(normalized);
  const complaint = top.meta?.complaint || isRealBugReport(normalized);

  // Venting at the bot — short human reply, not #help essay
  if (isVent(normalized) && /\b(broken|trash|mid|useless|stupid bot|bad bot)\b/i.test(normalized)) {
    if (onCooldown(message.author.id, "know:vent", 25_000)) return false;
    const ventLines = [
      "yeah I'm cooking on memory dumps now — if playvortex actually broke, #help with repro",
      "smh valid. extension bug? #help with repro steps",
      "roast noted. real bugs go #help",
      "ok ouch. site/extension bug → #help. me being weird? fair, scan again",
    ];
    return fireFact(message, pickFact(message.author.id, ventLines), "know:vent");
  }

  // Must be asking something or reporting a real problem — not just vibing
  // Link intent only on explicit link questions (retired flow)
  if (!question && !complaint && !["scam", "phish", "install"].includes(top.id)) {
    if (top.id === "bug" && !isRealBugReport(normalized)) return false;
    if (top.id === "link" && !/\blink\b/.test(normalized)) return false;
    if (top.score < AUTO_ANSWER) return false;
  }

  if (top.id === "bug" && !isRealBugReport(normalized)) return false;

  const factKeys = INTENT_FACTS[top.id];
  if (!factKeys?.length) {
    if (/\blink\b/.test(normalized) && /\b(vp|daily|economy)\b/.test(normalized)) {
      return fireFact(message, pickFact(message.author.id, ["economy"]), "knowledge:combo");
    }
    if (isIdentityAsk(normalized)) {
      return fireFact(message, pickFact(message.author.id, ["whatIsVortality"]), "knowledge:bot");
    }
    if (/\bwhat is vortex\b|\bwhat's vortex07\b|\bwhat is vortex07\b/.test(normalized)) {
      return fireFact(message, pickFact(message.author.id, ["whatIsVortex"]), "knowledge:v07");
    }
    if (/\bhierarchy\b|\badmin role\b|\bwho is admin\b/.test(normalized)) {
      return fireFact(message, pickFact(message.author.id, ["adminHierarchy"]), "knowledge:hier");
    }
    return false;
  }

  const mustAnswer =
    top.score >= AUTO_ANSWER ||
    (top.score >= HIGH_CONFIDENCE && (question || complaint)) ||
    ["scam", "phish", "install"].includes(top.id);

  if (!mustAnswer && !roll(isStaff ? 0.7 : 0.45)) return false;
  if (onCooldown(message.author.id, `know:${top.id}`, isStaff ? 20_000 : 35_000)) return false;

  let line = pickFact(message.author.id, factKeys);
  if (!line) return false;

  if (top.id === "theme") {
    if (/midnight/.test(normalized)) line = pickFact(message.author.id, ["midnight"]);
    else if (/legend|frame/.test(normalized)) line = pickFact(message.author.id, ["legend"]);
  }

  if (tier === TIER.ADMIN && top.id === "who") {
    line = pickFact(message.author.id, ["adminHierarchy", "whoMade"]);
  }

  return fireFact(message, staffPrefix(tier) + line, `knowledge:${top.id}`);
}

/** Open-chat: respond to clear questions even without @bot — dictionary-driven. */
export async function tryOpenChatAnswer(message, scan) {
  const text = scan.normalized;
  if (text.length < 8) return false;

  const question =
    isQuestion(text) ||
    isRealBugReport(text) ||
    /^(how|what|where|why|can|does|is|are|will|help)\b/i.test(text);

  if (isVent(text) && !isRealBugReport(text)) return false;

  if (!question) return false;
  if (!scan.top || scan.top.score < HIGH_CONFIDENCE) return false;
  if (scan.top.id === "botPing" || scan.top.id === "greet") return false;

  return tryKnowledgeAnswer(message, scan);
}

async function fireFact(message, line, cdKey) {
  if (!line) return false;
  if (onCooldown(message.author.id, cdKey, 30_000)) return false;

  const name = message.member?.displayName || message.author.username;
  const woven = weaveMemoryReply(message.author.id, name, line);

  await flairSleep(humanDelay() * 0.25);
  await safeReply(message, {
    content: woven.slice(0, 2000),
    flavorMode: "none",
    allowedMentions: { parse: [] },
  });
  return true;
}

/** Staff status — sessions if any remain; memory is the real brain now. */
export function staffStatusLine() {
  const linked = getAllSessions().length;
  return `sessions on disk: **${linked}**. bot online. guild memory scanning in background`;
}
