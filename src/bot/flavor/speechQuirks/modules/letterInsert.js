import {
  safePhrase,
  ruleId,
  alreadyNear,
  MAX_INSERTS,
  isProtectedRegion,
} from "../core/sanitize.js";

function applyOne(text, rule, ctx) {
  const letter = rule.letter.toLowerCase();
  const insert = rule.phrase;
  const wordRe = new RegExp(`\\b\\w*${letter}\\w*\\b`, "gi");
  const maxInserts = ctx?.maxInserts ?? MAX_INSERTS;
  const protectedPhrases = ctx?.protectedPhrases || [];

  return text.replace(wordRe, (word, offset) => {
    if ((ctx?.count ?? 0) >= maxInserts) return word;
    if (ctx?.modifiedWords?.has(offset)) return word;
    if (isProtectedRegion(text, offset, word, protectedPhrases)) return word;
    if (alreadyNear(text, offset, insert)) return word;

    if (ctx) {
      ctx.count += 1;
      ctx.modifiedWords.add(offset);
    }

    return `${word} ${insert}`;
  });
}

export default {
  id: "letter_insert",
  types: ["letter_insert"],
  phase: "insert",

  parse(text) {
    const rules = [];
    const patterns = [
      /you\s+must\s+say\s+(.+?)\s+after\s+(?:saying\s+)?(?:the\s+)?letter\s+([a-zA-Z])\b/gi,
      /say\s+(.+?)\s+after\s+saying\s+the\s+letter\s+([a-zA-Z])\b/gi,
      /this\s+applies\s+to\s+saying\s+the\s+letter\s+([a-zA-Z])\b[^a-z0-9]{0,80}?\b(?:say|add|insert)\s+(.+?)(?:\.|\?|$)/gi,
      /(?:can you |could you |please |pls )?say\s+(.+?)\s+every\s+time\s+you\s+(?:say|use|type|write|talk)\s+(?:the\s+)?letter\s+([a-zA-Z])\b/gi,
      /every\s+time\s+you\s+(?:say|use|type|write)\s+(?:the\s+)?letter\s+([a-zA-Z])\b[^a-z0-9]{0,40}?\bsay\s+(.+?)(?:\.|\?|thanks|it helps|seriously|$)/gi,
      /(?:when|whenever)\s+you\s+say\s+(?:the\s+)?letter\s+([a-zA-Z])\b[^a-z0-9]{0,40}?\bsay\s+(.+?)(?:\.|\?|thanks|it helps|$)/gi,
      /(?:for|on)\s+letter\s+([a-zA-Z])\s+(?:say|add|insert)\s+(.+?)(?:\.|,|$)/gi,
      /you\s+must\s+say\s+(.+?)\s+(?:every\s+)?(?:after\s+)?(?:the\s+)?letter\s+([a-zA-Z])\b/gi,
    ];

    for (const re of patterns) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(text)) !== null) {
        const letter = (m[2]?.length === 1 ? m[2] : m[1]).toLowerCase();
        const phrase = safePhrase(m[2]?.length === 1 ? m[1] : m[2]);
        if (phrase && /[a-z]/.test(letter)) {
          rules.push({ type: "letter_insert", letter, phrase, id: ruleId("letter", letter, phrase) });
        }
      }
    }
    return rules;
  },

  describe(rule) {
    return `letter **${rule.letter.toUpperCase()}** → "${rule.phrase}"`;
  },

  apply: applyOne,

  demo(rule) {
    const sample = rule.letter === "b" ? "bot broken" : `word with ${rule.letter}`;
    return applyOne(sample, rule);
  },
};
