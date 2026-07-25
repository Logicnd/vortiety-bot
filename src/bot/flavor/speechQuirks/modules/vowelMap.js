import { safePhrase, ruleId } from "../core/sanitize.js";

const LEET = { a: "@", e: "3", i: "1", o: "0", u: "u" };

function applyMap(text, rule) {
  return text.replace(/[aeiouAEIOU]/g, (v) => {
    const mapped = rule.map[v.toLowerCase()];
    if (!mapped) return v;
    return v === v.toUpperCase() ? mapped.toUpperCase() : mapped;
  });
}

export default {
  id: "vowel_map",
  types: ["vowel_map"],
  phase: "transform",

  parse(text) {
    const rules = [];
    const map = {};

    for (const m of text.matchAll(/\bchange\s+([aeiou])\s+to\s+(\S+)/gi)) {
      map[m[1].toLowerCase()] = m[2].slice(0, 4);
    }
    for (const m of text.matchAll(/\breplace\s+vowel\s+([aeiou])\s+with\s+(\S+)/gi)) {
      map[m[1].toLowerCase()] = m[2].slice(0, 4);
    }

    if (Object.keys(map).length) {
      rules.push({ type: "vowel_map", map: { ...map }, id: ruleId("vmap", ...Object.entries(map).flat()) });
    }

    const vowelAll = text.match(/(?:change|replace|swap)\s+(?:every|all)\s+vowels?\s+(?:to|with|into)\s+(.+?)(?:\.|\?|thanks|it helps|$)/i);
    if (vowelAll) {
      const rep = safePhrase(vowelAll[1]) || vowelAll[1].trim();
      if (/^(something|random|evil|weird|cursed)$/i.test(rep)) {
        rules.push({ type: "vowel_map", map: { ...LEET }, id: "vowel:leet" });
      }
    }

    return rules;
  },

  describe(rule) {
    return `vowels: ${Object.entries(rule.map).map(([k, v]) => `${k}→${v}`).join(", ")}`;
  },

  apply: applyMap,

  demo(rule) {
    return applyMap("based bot talking", rule);
  },
};
