import { safePhrase, ruleId } from "../core/sanitize.js";

export default {
  id: "vowel_replace",
  types: ["vowel_replace"],
  phase: "transform",

  parse(text) {
    const rules = [];
    const vowelAll = text.match(/(?:change|replace|swap)\s+(?:every|all)\s+vowels?\s+(?:to|with|into)\s+(.+?)(?:\.|\?|thanks|it helps|$)/i);
    if (vowelAll) {
      const rep = safePhrase(vowelAll[1]) || vowelAll[1].trim();
      if (rep && !/^(something|random|evil|weird|cursed)$/i.test(rep)) {
        const ch = rep.length === 1 ? rep : rep[0];
        rules.push({ type: "vowel_replace", char: ch, id: ruleId("vall", ch) });
      }
    }
    return rules;
  },

  describe(rule) {
    return `all vowels → **${rule.char}**`;
  },

  apply(text, rule) {
    return text.replace(/[aeiouAEIOU]/g, rule.char);
  },

  demo(rule) {
    return "based bot talking".replace(/[aeiouAEIOU]/g, rule.char);
  },
};
