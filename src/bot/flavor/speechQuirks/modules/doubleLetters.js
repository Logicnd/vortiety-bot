import { safePhrase, ruleId } from "../core/sanitize.js";

export default {
  id: "double_letters",
  types: ["double_letters"],
  phase: "transform",

  parse(text) {
    const rules = [];
    if (/\bdouble\s+(?:every|all)\s+letters?\b/i.test(text)) {
      rules.push({ type: "double_letters", id: "double:all" });
    }
    for (const m of text.matchAll(/\bdouble\s+(?:the\s+)?letter\s+([a-zA-Z])\b/gi)) {
      const letter = m[1].toLowerCase();
      rules.push({ type: "double_letters", letter, id: ruleId("double", letter) });
    }
    return rules;
  },

  describe(rule) {
    return rule.letter ? `double letter **${rule.letter.toUpperCase()}**` : "double all letters";
  },

  apply(text, rule) {
    if (rule.letter) {
      const re = new RegExp(rule.letter, "gi");
      return text.replace(re, (m) => m + m);
    }
    return text.replace(/[a-zA-Z]/g, (c) => c + c);
  },

  demo(rule) {
    return rule.letter ? "bot".replace(new RegExp(rule.letter, "gi"), (m) => m + m) : "bot".replace(/[a-zA-Z]/g, (c) => c + c);
  },
};
