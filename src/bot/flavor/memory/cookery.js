/**
 * Memory-aware reply spice — callbacks, welcome backs, quirk lore.
 * Heuristic cookery, not AI.
 */
import { pickFlavor } from "../../utils/flair.js";
import { getUserDossier, pickMemorableCallback, getServerHotTopics } from "../state/flavorMemory.js";
import { getSpeechQuirkStats } from "../speechQuirks/state.js";

export function buildMemoryContext(userId) {
  const dossier = getUserDossier(userId);
  const quirks = getSpeechQuirkStats();
  const memorable = pickMemorableCallback();
  const hotTopics = getServerHotTopics();

  return {
    dossier,
    activeRules: quirks.count || 0,
    memorable,
    hotTopics,
  };
}

export function maybeMemoryPrefix(userId, name) {
  const { dossier, memorable, activeRules } = buildMemoryContext(userId);
  if (!dossier) return null;

  // welcome back after restart / long absence
  if (dossier.returnVisits > 0 && dossier.messageCount <= 3 && Math.random() < 0.55) {
    return pickFlavor([
      `welcome back ${name}`,
      `${name} returned. chat remembers`,
      `oh ${name} is back`,
      `wb ${name} — I still have ${activeRules} speech rules loaded btw`,
    ]);
  }

  // they set quirks before
  if (dossier.quirkCount > 0 && dossier.lastQuirk && Math.random() < 0.35) {
    const hint = dossier.lastQuirk.summary.slice(0, 60);
    return pickFlavor([
      `${name} still cooking with that "${hint}" rule`,
      `you really made me say weird stuff last time ${name}`,
      `${name} and their speech experiments arc`,
      `I remember you ${name}. rules don't reset on restart`,
    ]);
  }

  // callback to memorable chat line
  if (memorable && Math.random() < 0.22) {
    const snip = memorable.text.slice(0, 45);
    return pickFlavor([
      `still thinking about "${snip}"`,
      `chat said "${snip}" and moved on`,
      `remember when someone said "${snip}"`,
    ]);
  }

  return null;
}

export function maybeMemorySuffix(userId) {
  const { dossier, activeRules } = buildMemoryContext(userId);
  if (!dossier || activeRules < 2) return null;

  if (dossier.botReplyCount > 5 && Math.random() < 0.18) {
    return pickFlavor([
      `(rule ${activeRules} still active from before restart)`,
      `(yeah I persist now)`,
      `(memory locked in)`,
    ]);
  }
  return null;
}

export function weaveMemoryReply(userId, name, baseLine) {
  const prefix = maybeMemoryPrefix(userId, name);
  const suffix = maybeMemorySuffix(userId);
  let out = baseLine;
  if (prefix && !out.toLowerCase().includes(prefix.toLowerCase().slice(0, 12))) {
    out = `${prefix}. ${out}`;
  }
  if (suffix) out = `${out} ${suffix}`;
  return out.slice(0, 2000);
}

export function buildQuirkAckMemory(userId, name, rules) {
  const dossier = getUserDossier(userId);
  const summary = rules.map((r) => r.type).join(", ");

  if (!dossier?.quirkCount) {
    return pickFlavor([
      `first speech rule saved for ${name} — survives restart`,
      `locked in ${name}. I'll remember this after reboot`,
      `parsed ${rules.length} rules. persisted to disk`,
    ]);
  }

  return pickFlavor([
    `${name} rule #${dossier.quirkCount + 1} — still got the old ones too`,
    `stacking more rules on top of your ${dossier.quirkCount} previous requests`,
    `you've asked ${dossier.quirkCount} times before. I remember all of it`,
    `another ${summary} request from ${name}. memory updated`,
    `don't even think I'm forgetting this after restart ${name}`,
  ]);
}
