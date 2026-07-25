import { safePhrase, cleanWord, ruleId, alreadyNear, MAX_INSERTS, isProtectedRegion } from "../core/sanitize.js";

const SKIP = new Set(["a", "an", "as", "at", "am", "are"]);

function applyAfterWord(text, rule, ctx) {
  const trigger = rule.trigger.toLowerCase();
  const insert = rule.phrase;
  const maxInserts = ctx?.maxInserts ?? MAX_INSERTS;
  const protectedPhrases = ctx?.protectedPhrases || [];

  if (rule.matchStart || trigger.length === 1) {
    const re = new RegExp(`\\b([${trigger}${trigger.toUpperCase()}][a-z']*)\\b`, "g");
    return text.replace(re, (word, offset) => {
      if ((ctx?.count ?? 0) >= maxInserts) return word;
      if (ctx?.modifiedWords?.has(offset)) return word;
      const lower = word.toLowerCase();
      if (SKIP.has(lower) && trigger.length === 1) return word;
      if (lower.startsWith("albuq")) return word;
      if (isProtectedRegion(text, offset, word, protectedPhrases)) return word;
      if (alreadyNear(text, offset, insert)) return word;
      if (ctx) {
        ctx.count += 1;
        ctx.modifiedWords.add(offset);
      }
      return rule.repeat ? `${word} ${insert} ${word}` : `${word} ${insert}`;
    });
  }

  const re = new RegExp(`\\b(${trigger})\\b`, "gi");
  return text.replace(re, (word, offset) => {
    if ((ctx?.count ?? 0) >= maxInserts) return word;
    if (ctx?.modifiedWords?.has(offset)) return word;
    if (isProtectedRegion(text, offset, word, protectedPhrases)) return word;
    if (alreadyNear(text, offset, insert)) return word;
    if (ctx) {
      ctx.count += 1;
      ctx.modifiedWords.add(offset);
    }
    return rule.repeat ? `${word} ${insert} ${word}` : `${word} ${insert}`;
  });
}

export default {
  id: "after_word",
  types: ["after_word"],
  phase: "insert",

  parse(text) {
    const rules = [];
    const afterWord = text.match(
      /after\s+(?:the\s+)?word\s+([a-zA-Z]+)[\s\S]*?(?:add|say|insert|put)\s+(.+?)(?:\.|\?|because|it helps|thanks|$)/i,
    );
    if (afterWord) {
      const trigger = cleanWord(afterWord[1]);
      let phrase = safePhrase(afterWord[2]);
      if (phrase) {
        phrase = phrase.replace(/\s+(you should )?say the word again.*$/i, "").trim();
        const repeat = /say the word again|say it again|repeat the word/i.test(text);
        rules.push({
          type: "after_word",
          trigger,
          phrase,
          repeat,
          matchStart: /^[a-zA-Z]$/.test(trigger),
          id: ruleId("word", trigger, phrase),
        });
      }
    }

    if (/\balbuq?uer?que\b/i.test(text) && /\b(word\s*a|after the word|read better|helps?\s+me\s+read)\b/i.test(text)) {
      rules.push({
        type: "after_word",
        trigger: "a",
        phrase: "albuqurque new mexico",
        repeat: true,
        matchStart: true,
        id: "word:a:albuqurque",
      });
    }

    return rules;
  },

  describe(rule) {
    return `word **${rule.trigger}** → "${rule.phrase}"${rule.repeat ? " + repeat" : ""}`;
  },

  apply: applyAfterWord,

  demo(rule) {
    return applyAfterWord("noted anyway", rule);
  },
};
