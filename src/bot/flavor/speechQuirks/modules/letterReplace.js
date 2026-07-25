import { safePhrase, ruleId } from "../core/sanitize.js";

function applyReplace(text, rule) {
  const from = rule.from.toLowerCase();
  const to = rule.to;
  const re = new RegExp(from, "gi");
  return text.replace(re, (m) => (m === m.toUpperCase() ? to.toUpperCase() : to));
}

export default {
  id: "letter_replace",
  types: ["letter_replace"],
  phase: "transform",

  parse(text) {
    const rules = [];
    for (const m of text.matchAll(/\b(?:replace|change|swap)\s+(?:the\s+)?letter\s+([a-zA-Z])\s+(?:to|with|into)\s+(\S+)/gi)) {
      const from = m[1].toLowerCase();
      const to = safePhrase(m[2]) || m[2].slice(0, 4);
      if (/^[a-z]$/.test(from) && to) {
        rules.push({ type: "letter_replace", from, to, id: ruleId("lrep", from, to) });
      }
    }
    // change every B to True
    for (const m of text.matchAll(/\bchange\s+every\s+([a-zA-Z])\s+to\s+(\S+)/gi)) {
      const from = m[1].toLowerCase();
      const to = safePhrase(m[2]) || m[2].slice(0, 8);
      if (/^[a-z]$/.test(from) && to) {
        rules.push({ type: "letter_replace", from, to, id: ruleId("lrep", from, to) });
      }
    }
    return rules;
  },

  describe(rule) {
    return `replace letter **${rule.from.toUpperCase()}** → **${rule.to}**`;
  },

  apply: applyReplace,

  demo(rule) {
    return applyReplace("bot based chat", rule);
  },
};
