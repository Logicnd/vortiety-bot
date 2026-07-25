import { safePhrase, ruleId } from "../core/sanitize.js";

const CONSONANTS = "bcdfghjklmnpqrstvwxyz".split("");

function applyConsonantMap(text, rule) {
  return text.replace(/[bcdfghjklmnpqrstvwxyzBCDFGHJKLMNPQRSTVWXYZ]/g, (c) => {
    const mapped = rule.map[c.toLowerCase()];
    if (!mapped) return c;
    return c === c.toUpperCase() ? mapped.toUpperCase() : mapped;
  });
}

export default {
  id: "consonant_map",
  types: ["consonant_map"],
  phase: "transform",

  parse(text) {
    const rules = [];
    const map = {};

    for (const m of text.matchAll(/\bchange\s+consonant\s+([bcdfghjklmnpqrstvwxyz])\s+to\s+(\S+)/gi)) {
      map[m[1].toLowerCase()] = m[2].slice(0, 4);
    }

    if (/\bchange\s+(?:every|all)\s+consonants?\s+to\s+(\S+)/i.test(text)) {
      const rep = text.match(/\bchange\s+(?:every|all)\s+consonants?\s+to\s+(\S+)/i)?.[1];
      if (rep) {
        for (const c of CONSONANTS) map[c] = rep.slice(0, 2);
      }
    }

    if (Object.keys(map).length) {
      rules.push({ type: "consonant_map", map, id: ruleId("cmap", ...Object.keys(map).sort()) });
    }
    return rules;
  },

  describe(rule) {
    const n = Object.keys(rule.map || {}).length;
    return n > 4 ? `consonant map (${n} letters)` : `consonants: ${Object.entries(rule.map).map(([k, v]) => `${k}→${v}`).join(", ")}`;
  },

  apply: applyConsonantMap,

  demo(rule) {
    return applyConsonantMap("chat bot test", rule);
  },
};
