/**
 * NL controls for language voice + one-shot translate / say-in-X.
 */
import { pickFlavor } from "../../utils/flair.js";
import { isMasterUser, isStaffUser } from "../constants.js";
import { mentionsBot, onCooldown, safeReply, humanDelay } from "../engine.js";
import { sleep } from "../../utils/flair.js";
import { generateGeminiText, geminiEnabled } from "./gemini.js";
import {
  LANGS,
  resolveLangCode,
  setReplyLanguage,
  getReplyLanguage,
  addGlossaryEntry,
  removeGlossaryEntry,
  clearGlossary,
  languageStatusLine,
  listGlossary,
} from "./languageVoice.js";

function stripBotMention(text, message) {
  let t = String(text || "");
  const id = message.client.user?.id;
  if (id) t = t.replace(new RegExp(`<@!?${id}>`, "g"), "");
  return t.trim();
}

function canSetGlobalLanguage(userId) {
  return isStaffUser(userId) || isMasterUser(userId);
}

/**
 * @returns {Promise<boolean>}
 */
export async function tryLanguagePass(message) {
  if (!message.guild || message.author.bot) return false;
  const raw = stripBotMention(message.content, message);
  if (!raw || raw.length < 3) return false;

  const pinged = mentionsBot(message);
  const replyToBot = message.mentions?.repliedUser?.id === message.client.user?.id;
  const addressed = pinged || replyToBot;
  const lower = raw.toLowerCase();

  // Status — anyone
  if (
    addressed &&
    /\b(language status|what language|which language|язык\??|на каком языке)\b/i.test(lower)
  ) {
    if (onCooldown(message.author.id, "lang-status", 8_000)) return true;
    await safeReply(message, { content: languageStatusLine(), skipFlavor: true });
    return true;
  }

  // Set reply language (staff) — also allow "отвечай по-русски" without @ for masters
  const speakMatch =
    lower.match(
      /\b(?:speak|talk|reply|answer|respond|отвечай|говори)\s+(?:in\s+|on\s+|по[-\s]?)?([a-zа-яё\-]+)\b/i,
    ) ||
    lower.match(/\blanguage\s*[:=]?\s*([a-zа-яё\-]+)\b/i) ||
    lower.match(/\bswitch\s+to\s+([a-zа-яё\-]+)\b/i) ||
    lower.match(/\bпо[-\s]?русски\b/i);

  if (speakMatch) {
    const token = speakMatch[1] || (/\bпо[-\s]?русски\b/i.test(lower) ? "russian" : null);
    const code = resolveLangCode(token);
    if (code && (addressed || canSetGlobalLanguage(message.author.id))) {
      if (!canSetGlobalLanguage(message.author.id)) {
        await safeReply(message, {
          content: pickFlavor([
            "only staff can lock my reply language — ask an owner, or use `translate to russian: …` once",
            "global language = staff. one-shot: `say in russian: hi`",
          ]),
          skipFlavor: true,
        });
        return true;
      }
      if (onCooldown(message.author.id, "lang-set", 6_000)) return true;
      const lang = setReplyLanguage(code);
      await safeReply(message, {
        content: pickFlavor([
          `bet — I'll mostly talk **${lang.label}** (${lang.native}) now`,
          `language locked: **${lang.label}**. teach words with \`always say hi as привет\``,
          `ок, режим **${lang.native}**. слово → \`always say X as Y\``,
        ]),
        skipFlavor: true,
      });
      return true;
    }
  }

  // Reset to English
  if (
    addressed &&
    /\b(speak english|talk english|language english|reset language|stop (russian|spanish|speaking [a-z]+)|english mode)\b/i.test(
      lower,
    )
  ) {
    if (!canSetGlobalLanguage(message.author.id)) {
      await safeReply(message, {
        content: "staff sets global language. you can still `say in english: …` once",
        skipFlavor: true,
      });
      return true;
    }
    setReplyLanguage("en");
    await safeReply(message, { content: "back to English. glossary still applies unless you clear it", skipFlavor: true });
    return true;
  }

  // Clear glossary
  if (addressed && /\b(clear (word )?translations|clear glossary|forget all words)\b/i.test(lower)) {
    if (!canSetGlobalLanguage(message.author.id)) return false;
    const n = clearGlossary();
    await safeReply(message, { content: `cleared **${n}** word map entries`, skipFlavor: true });
    return true;
  }

  // Forget one word
  const forget = lower.match(/\b(?:forget|unlearn|remove)\s+(?:word\s+)?["']?([^"'\n]{1,40}?)["']?\s*$/i);
  if (addressed && forget && canSetGlobalLanguage(message.author.id)) {
    const n = removeGlossaryEntry(forget[1]);
    await safeReply(message, {
      content: n ? `forgot **${forget[1].trim()}** (${n})` : `couldn't find that word in the map`,
      skipFlavor: true,
    });
    return true;
  }

  // Teach word: always say X as Y / say X as Y / translate word X to Y
  const teach =
    raw.match(
      /\b(?:always\s+)?(?:say|use|call)\s+["']?([^"'=\n]{1,40}?)["']?\s+(?:as|→|->|=)\s+["']?([^"'\n]{1,40}?)["']?\s*$/i,
    ) ||
    raw.match(
      /\btranslate\s+word\s+["']?([^"'\n]{1,40}?)["']?\s+(?:to|into|as|→|->)\s+["']?([^"'\n]{1,40}?)["']?\s*$/i,
    ) ||
    raw.match(
      /\b(?:in|to)\s+([a-zа-яё\-]+)\s+(?:say|use)\s+["']?([^"'\n]{1,40}?)["']?\s+as\s+["']?([^"'\n]{1,40}?)["']?\s*$/i,
    );

  if (teach && (addressed || /^(always\s+say|translate\s+word)\b/i.test(raw))) {
    let from;
    let to;
    let langHint = null;
    if (teach.length === 4 && teach[3]) {
      // in russian say X as Y
      langHint = resolveLangCode(teach[1]);
      from = teach[2];
      to = teach[3];
    } else {
      from = teach[1];
      to = teach[2];
    }
    from = String(from || "").trim();
    to = String(to || "").trim();
    // Don't steal speech-quirk "say True Australia every letter B"
    if (/\bevery\s+letter\b/i.test(raw) || /\bafter\s+(any|every)\s+word\b/i.test(raw)) {
      return false;
    }
    if (from && to && from.length <= 40 && to.length <= 40) {
      if (onCooldown(message.author.id, "lang-gloss", 5_000)) return true;
      const entry = addGlossaryEntry(from, to, {
        by: message.author.id,
        byName: message.member?.displayName || message.author.username,
        lang: langHint,
      });
      await safeReply(message, {
        content: pickFlavor([
          `locked in — **${entry.from}** → **${entry.to}** (all my replies)`,
          `ok word map: **${entry.from}** becomes **${entry.to}**`,
          `запомнил: **${entry.from}** → **${entry.to}**`,
        ]),
        skipFlavor: true,
      });
      return true;
    }
  }

  // List glossary
  if (addressed && /\b(list (word )?translations|show glossary|word map)\b/i.test(lower)) {
    const gloss = listGlossary();
    if (!gloss.length) {
      await safeReply(message, {
        content: "word map empty. teach: `always say hi as привет`",
        skipFlavor: true,
      });
      return true;
    }
    const body = gloss
      .slice(0, 25)
      .map((g, i) => `${i + 1}. **${g.from}** → **${g.to}**`)
      .join("\n");
    await safeReply(message, { content: `word map:\n${body}`.slice(0, 1900), skipFlavor: true });
    return true;
  }

  // One-shot: translate to russian: … / say in russian: …
  const oneshot =
    raw.match(
      /\b(?:translate|say|write|reply)\s+(?:this\s+)?(?:to|in|into)\s+([a-zа-яё\-]+)\s*[:\-–]\s*([\s\S]+)/i,
    ) ||
    raw.match(/\b(?:переведи|скажи)\s+(?:на\s+)?([a-zа-яё\-]+)\s*[:\-–]\s*([\s\S]+)/i);

  if (oneshot && (addressed || oneshot[2]?.length > 2)) {
    if (!addressed && !pinged) return false;
    const code = resolveLangCode(oneshot[1]) || (/\bрус/i.test(oneshot[1]) ? "ru" : null);
    const payload = String(oneshot[2] || "").trim().slice(0, 800);
    if (!code || !payload) return false;
    if (onCooldown(message.author.id, "lang-oneshot", 10_000)) return true;

    const lang = LANGS[code];
    await sleep(humanDelay() * 0.25);

    if (!geminiEnabled()) {
      await safeReply(message, {
        content: `can't free-translate without Gemini — teach words instead: \`always say ${payload.slice(0, 20)} as …\``,
        skipFlavor: true,
      });
      return true;
    }

    let out = null;
    try {
      out = await generateGeminiText(
        `Translate or rewrite the following into natural ${lang.label} (${lang.native}) Discord chat slang. Keep meaning. Output ONLY the ${lang.label} text, no quotes or notes.\n\n${payload}`,
        {
          system: `You are a translator for a Discord bot. Output only the translation in ${lang.label}. No preamble.`,
          maxTokens: 220,
          temperature: 0.4,
        },
      );
    } catch {
      out = null;
    }

    if (!out) {
      await safeReply(message, {
        content: "translate failed (quota?). try again or teach specific words",
        skipFlavor: true,
      });
      return true;
    }

    await safeReply(message, {
      content: String(out).trim().slice(0, 1900),
      skipFlavor: true,
    });
    return true;
  }

  return false;
}
