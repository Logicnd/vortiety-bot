import { cleanWord, ruleId } from "../core/sanitize.js";

const BLOCKED_SUFFIX = new Set(["the", "a", "an", "to", "any", "word", "letters", "letter", "and"]);

const PARSE_PATTERNS = [
  // "add the 2 letters P and U" / "letters P and U" (multi-letter forms first)
  /(?:after\s+(?:you\s+say\s+)?(?:any|every)\s+word\s+)?add\s+(?:the\s+(?:\d+\s+)?letters?\s+)?([A-Za-z])\s+(?:and|&)\s+([A-Za-z])\b/gi,
  /(?:after\s+(?:you\s+say\s+)?(?:any|every)\s+word\s+)?add\s+(?:the\s+)?(?:\d+\s+)?letters?\s+([A-Za-z])\s+(?:and|&)\s+([A-Za-z])\b/gi,
  /after\s+(?:you\s+say\s+)?(?:any|every)\s+word\s+add\s+(?:the\s+letters?\s+)(?!the\b)([A-Za-z]{1,12})\b/gi,
  /after\s+(?:you\s+say\s+)?(?:any|every)\s+word\s+add\s+(?!the\b)([A-Za-z]{1,12})\b/gi,
  /add\s+([A-Za-z]{1,12})\s+(?:after|to)\s+(?:any|every)\s+word/gi,
  /you\s+must\s+add\s+([A-Za-z]{1,12})\s+to\s+(?:any|every)\s+word/gi,
  /add\s+([A-Za-z]{1,12})\s+after\s+(?:you\s+say\s+)?(?:any|every)\s+word/gi,
];

function suffixFromMatch(m) {
  if (m[2] && m[1]?.length === 1 && m[2]?.length === 1) {
    return `${m[1].toUpperCase()}${m[2].toUpperCase()}`;
  }
  return cleanWord(m[1]);
}

function isValidSuffix(suffix) {
  if (!suffix || suffix.length > 12) return false;
  return !BLOCKED_SUFFIX.has(suffix.toLowerCase());
}

export default {
  id: "word_suffix",
  types: ["word_suffix"],
  phase: "word_wrap",

  parse(text) {
    const rules = [];
    const seen = new Set();

    for (const re of PARSE_PATTERNS) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(text)) !== null) {
        const suffix = suffixFromMatch(m);
        if (!isValidSuffix(suffix)) continue;
        const key = suffix.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        rules.push({
          type: "word_suffix",
          suffix,
          id: ruleId("word_suffix", suffix),
        });
      }
    }

    return rules;
  },

  describe(rule) {
    return `suffix every word: **${rule.suffix}**`;
  },

  apply(text, rule) {
    const suffix = String(rule.suffix || "");
    if (!suffix) return text;
    return text.replace(/\b(\w+)\b/g, (word) => `${word}${suffix}`);
  },

  demo(rule) {
    return `ok${rule.suffix} noted${rule.suffix}`;
  },
};
