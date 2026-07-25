import { logger } from "../../../utils/logger.js";
import { safeReply, onCooldown, mentionsBot } from "../engine.js";
import {
  describeRule,
  demoRule,
  applyAllRules,
  isQuirkRequest,
  isQuirkBundleWithoutPing,
} from "./core/registry.js";
import { parseBundledMessage } from "./core/bundleParser.js";
import { addSpeechRules, getSpeechRules } from "./state.js";
import { recordQuirkRequest } from "../state/flavorMemory.js";
import { buildQuirkAckMemory } from "../memory/cookery.js";
import { tryAlphabetRecite, isAlphabetReciteRequest } from "./modules/alphabetRecite.js";
import { applyLanguageVoice } from "../cognition/languageVoice.js";

export { applyAllRules as applySpeechQuirks, getSpeechRules };
export { isQuirkBundleWithoutPing };

/** @typedef {'none' | 'natural' | 'voice'} FlavorMode */

const NATURAL_RULE_TYPES = new Set(["after_word"]);

/** Final outgoing text — speech rules scoped by mode (default: natural). */
export function flavorText(text, max = 2000, opts = {}) {
  const mode = opts.mode || "natural";
  const raw = String(text || "");
  let out = raw;

  if (mode !== "none") {
    let rules = getSpeechRules();
    if (mode === "natural") {
      rules = rules.filter((r) => NATURAL_RULE_TYPES.has(r.type));
    }
    /* voice = full stack */
    out = applyAllRules(raw, rules);
  }

  // Language glossary + phrasebook (even when quirks are skipped)
  if (opts.skipLanguage !== true) {
    out = applyLanguageVoice(out);
  }

  return out.slice(0, max);
}

function shouldTryQuirkSave(raw, { mentioned, replyToBot }) {
  if (mentioned || replyToBot) return isQuirkRequest(raw);
  return isQuirkBundleWithoutPing(raw);
}

export async function tryHandleSpeechQuirkRequest(message) {
  const raw = String(message.content || "").trim();
  if (!raw || raw.length < 10) return false;

  const replyToBot = await isReplyToBot(message);
  const mentioned = mentionsBot(message);
  const saveAttempt = shouldTryQuirkSave(raw, { mentioned, replyToBot });

  if (saveAttempt && !onCooldown(message.author.id, "speech-quirk-req", 15_000)) {
    const rules = parseBundledMessage(raw, { replyToBot });
    if (rules.length) {
      const displayName = message.member?.displayName || message.author.username;
      addSpeechRules(rules, message.author.id, { displayName });
      recordQuirkRequest(message.author.id, displayName, rules);

      const demoParts = rules.slice(0, 3).map((r) => {
        let d = demoRule(r);
        if (d.length > 120) d = `${d.slice(0, 117)}...`;
        return d;
      });

      const summary = rules.map((r) => describeRule(r)).join("\n");
      const ack = buildQuirkAckMemory(message.author.id, displayName, rules);

      const demoRaw = demoParts.join(" · ");
      const demo = applyAllRules(demoRaw, rules);

      await safeReply(message, {
        content: `${ack}\n*demo:* ${demo}\n${summary}\n_persisted — survives restart_`.slice(0, 2000),
        skipFlavor: true,
      });

      logger.log("BOT", `speech quirk +${rules.length} [${rules.map((r) => r.type).join(",")}] ← ${message.author.tag}`);

      if (isAlphabetReciteRequest(raw)) {
        await tryAlphabetRecite(message, { skipCooldown: true });
      }
      return true;
    }

    if ((mentioned || replyToBot) && !isAlphabetReciteRequest(raw)) {
      await safeReply(message, {
        content:
          "couldn't parse that — try:\n• `say True Australia every letter B`\n• `add PU after any word`\n• `say KIOJOHNVORTEX at the start of every letter you say`",
        skipFlavor: true,
      });
      return true;
    }
  }

  if (isAlphabetReciteRequest(raw)) {
    return tryAlphabetRecite(message);
  }

  return false;
}

async function isReplyToBot(message) {
  if (!message.reference?.messageId) return false;
  const botId = message.client.user?.id;
  if (!botId) return false;
  let ref = message.channel?.messages?.cache?.get(message.reference.messageId);
  if (!ref && message.channel?.messages?.fetch) {
    ref = await message.channel.messages.fetch(message.reference.messageId).catch(() => null);
  }
  return ref?.author?.id === botId;
}

export { isQuirkRequest as isSpeechQuirkRequest };
export { parseBundledMessage as parseSpeechQuirkRequest };
