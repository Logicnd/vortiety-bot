import { safePhrase, cleanWord, ruleId } from "../core/sanitize.js";

export default {
  id: "word_swap",
  types: ["word_swap"],
  phase: "transform",

  parse(text) {
    const rules = [];
    for (const m of text.matchAll(/\b(?:replace|change|swap)\s+(?:the\s+)?word\s+(\S+)\s+(?:to|with|into)\s+(.+?)(?:\.|,|$)/gi)) {
      const from = cleanWord(m[1]);
      const to = safePhrase(m[2]);
      if (from && to) {
        rules.push({ type: "word_swap", from, to, id: ruleId("wswap", from, to) });
      }
    }
    // call X Y instead — rename word
    for (const m of text.matchAll(/\bcall\s+(\S+)\s+(.+?)\s+instead\b/gi)) {
      const from = cleanWord(m[1]);
      const to = safePhrase(m[2]);
      if (from && to) {
        rules.push({ type: "word_swap", from, to, id: ruleId("wswap", from, to) });
      }
    }
    // say hi as привет / always say bodyguard as телохранитель
    for (const m of text.matchAll(
      /\b(?:always\s+)?(?:say|use)\s+["']?([^"'\n=]{1,40}?)["']?\s+(?:as|→|->)\s+["']?([^"'\n.]{1,40}?)["']?(?:\.|,|$)/gi,
    )) {
      const from = cleanWord(m[1]);
      const to = safePhrase(m[2]);
      if (from && to && !/\bevery\s+letter\b/i.test(text)) {
        rules.push({ type: "word_swap", from, to, id: ruleId("wswap", from, to) });
      }
    }
    return rules;
  },

  describe(rule) {
    return `word **${rule.from}** → **${rule.to}**`;
  },

  apply(text, rule) {
    const esc = String(rule.from).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`(?<![\\p{L}\\p{N}_])${esc}(?![\\p{L}\\p{N}_])`, "giu");
    return text.replace(re, rule.to);
  },

  demo(rule) {
    return `the ${rule.from} is here`.replace(
      new RegExp(`(?<![\\p{L}\\p{N}_])${String(rule.from).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}_])`, "giu"),
      rule.to,
    );
  },
};
