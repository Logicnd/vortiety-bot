import { parseAllModules } from "./registry.js";
import { mergeRules } from "./sanitize.js";

function stripMentions(text) {
  return String(text || "")
    .replace(/<@[!&]?\d+>/g, "")
    .replace(/@\w+(?:'s)?\s+[\w']+/gi, "")
    .trim();
}

function youMustCount(text) {
  return (String(text || "").match(/\byou\s+must\b/gi) || []).length;
}

function splitChunks(text, { replyToBot = false } = {}) {
  const cleaned = stripMentions(text);
  if (!cleaned) return [];

  const multiYouMust = youMustCount(cleaned) >= 1;
  if (replyToBot || multiYouMust) {
    const parts = cleaned
      .split(/(?=\byou\s+must\b)/gi)
      .map((s) => s.trim())
      .filter((s) => s.length >= 8);
    if (parts.length > 1) return parts;
  }

  const byBreak = cleaned
    .split(/(?:[.\n!?]+|(?=<@)|(?=@\w))/g)
    .map((s) => s.trim())
    .filter((s) => s.length >= 8);

  if (byBreak.length > 1) return byBreak;

  return [cleaned];
}

/** Parse bundled @bot spam or multi-rule reply blocks into merged rules. */
export function parseBundledMessage(text, opts = {}) {
  const chunks = splitChunks(text, opts);
  let merged = [];

  for (const chunk of chunks) {
    merged = mergeRules(merged, parseAllModules(chunk));
  }

  if (!merged.length && chunks.length > 1) {
    merged = parseAllModules(stripMentions(text));
  }

  if (!merged.length) {
    merged = parseAllModules(stripMentions(text));
  }

  return merged;
}
