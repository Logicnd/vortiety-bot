import { getUserTier, TIER } from "./constants.js";
import { onCooldown, humanRespond, roll } from "./engine.js";

const MEMBER_GOOD_BOT = [
  "thanks I try",
  "W ty",
  "good human?",
  "🫡",
  "noted bestie",
  "I'll take that",
];

const MEMBER_OVERRIDE = [
  "override is master/admin only lol",
  "nice try — only owners and admins get override",
  "you're not my boss boss. masters/admins are",
  "override denied. hierarchy exists",
];

const MEMBER_BODYGUARD = [
  "bodyguard protects owners not randoms",
  "I only take bodyguard orders from masters + admins",
  "you want bodyguard? become staff or ask nicely in #help",
  "I'm hired muscle for owners. you're... chat",
  "cute. bodyguard mode isn't a vibe you can unlock with that sentence",
  "protecting you? nah. protecting them from you? maybe",
  "bodyguard ≠ personal assistant. try /help",
  "wrong clearance level. try again when you're staff",
  "I guard owners. you get sass. fair trade",
  "say the magic words: be an owner. until then, no",
  "perimeter's for them. you're on the fun side of the fence",
  "bodyguard check failed — you're not on the list",
  "I can yell at people who ping owners. that's the product",
  "protect me? protect the chat from mid takes instead",
  "hired for masters. available for banter",
];

/** Phrases that looked broken because they were master-only — members get real replies now. */
export async function handleMemberStaffPhrases(message) {
  if (getUserTier(message.author.id) !== TIER.MEMBER) return false;

  const text = String(message.content || "").toLowerCase().trim();
  const id = message.author.id;

  if (/^(good bot|best bot|who'?s a good bot)$/i.test(text) || /\bgood bot\b/i.test(text)) {
    if (!onCooldown(id, "mem-good", 20_000)) {
      await humanRespond(message, MEMBER_GOOD_BOT, { reactKind: "yes", reactOnlyChance: 0.25 });
      return true;
    }
  }

  if (/\b(override|vortality override)\b/i.test(text) && text.length < 60) {
    if (!onCooldown(id, "mem-ovr", 45_000)) {
      await humanRespond(message, MEMBER_OVERRIDE, { reactOnlyChance: 0.15 });
      return true;
    }
  }

  if (/^(bodyguard|protect me|guard me)$/i.test(text) || (/\bbodyguard\b/i.test(text) && text.length < 40)) {
    if (!onCooldown(id, "mem-bg", 45_000)) {
      await humanRespond(message, MEMBER_BODYGUARD);
      return true;
    }
  }

  if (/\bstatus\b/i.test(text) && text.length < 40 && roll(0.85)) {
    if (!onCooldown(id, "mem-stat", 60_000)) {
      await humanRespond(message, [
        "status: online. I'm not giving you linked counts — that's staff",
        "I'm fine. you're fine. /help exists",
        "alive. use /help or /economy daily",
      ]);
      return true;
    }
  }

  return false;
}
