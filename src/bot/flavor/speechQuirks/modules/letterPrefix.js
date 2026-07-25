import { safePhrase, ruleId, MAX_INSERTS } from "../core/sanitize.js";

const PARSE_PATTERNS = [
  /(?:please\s+|pls\s+)?say\s+(.+?)\s+at\s+the\s+(?:start|beginning)\s+of\s+every\s+letter(?:\s+you\s+(?:say|type|write|talk))?/gi,
  /you\s+must\s+say\s+(.+?)\s+at\s+the\s+(?:start|beginning)\s+of\s+every\s+letter/gi,
  /at\s+the\s+(?:start|beginning)\s+of\s+every\s+letter(?:\s+you\s+(?:say|type|write))?[^.!?]{0,60}?\bsay\s+(.+?)(?:\.|\?|!|$)/gi,
  /(?:prefix|prepend)\s+(.+?)\s+(?:to|before)\s+every\s+letter(?:\s+you\s+say)?/gi,
  /every\s+letter(?:\s+you\s+say)?\s+(?:should\s+)?(?:start|begin)\s+with\s+(.+?)(?:\.|\?|!|$)/gi,
];

function phraseFromMatch(m) {
  return safePhrase(m[1] || m[2]);
}

export function getGlobalLetterPrefix(rules) {
  const rule = (rules || []).find((r) => r.type === "letter_prefix");
  return rule?.phrase || null;
}

export default {
  id: "letter_prefix",
  types: ["letter_prefix"],
  phase: "insert",

  parse(text) {
    const rules = [];
    const seen = new Set();

    for (const re of PARSE_PATTERNS) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(text)) !== null) {
        const phrase = phraseFromMatch(m);
        if (!phrase) continue;
        const key = phrase.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        rules.push({
          type: "letter_prefix",
          phrase,
          id: ruleId("letter_prefix", phrase),
        });
      }
    }

    return rules;
  },

  describe(rule) {
    return `prefix every letter: **${rule.phrase}**`;
  },

  apply(text, rule, ctx) {
    const prefix = String(rule.phrase || "").trim();
    if (!prefix) return text;
    const maxInserts = ctx?.maxInserts ?? MAX_INSERTS;
    let count = ctx?.count ?? 0;

    return text.replace(/\b([A-Za-z])\b/g, (letter, offset, full) => {
      if (count >= maxInserts) return letter;
      const before = full.slice(Math.max(0, offset - prefix.length - 2), offset);
      if (before.toLowerCase().endsWith(prefix.toLowerCase())) return letter;
      count += 1;
      if (ctx) ctx.count = count;
      return `${prefix} ${letter}`;
    });
  },

  demo(rule) {
    return `${rule.phrase} A · ${rule.phrase} B · ${rule.phrase} C`;
  },
};
