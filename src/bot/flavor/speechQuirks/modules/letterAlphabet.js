import { safePhrase, ruleId, alreadyNear, MAX_INSERTS, isProtectedRegion } from "../core/sanitize.js";

const ALPHA = "abcdefghijklmnopqrstuvwxyz".split("");

/** Extract A→phrase mappings from many list formats. */
function parseAlphabetMap(text) {
  /** @type {Record<string, string>} */
  const map = {};

  function add(letter, phrase) {
    const l = String(letter || "").toLowerCase();
    const p = safePhrase(phrase);
    if (!/^[a-z]$/.test(l) || !p) return;
    map[l] = p;
  }

  // A=apple B=ball (space-separated, no commas)
  for (const m of text.matchAll(/\b([A-Za-z])\s*=\s*([a-zA-Z][a-zA-Z0-9' -]{0,40}?)(?=\s+[A-Za-z]\s*=|\s*[,;.]|\s*$)/g)) {
    add(m[1], m[2]);
  }

  // A = apple, B = ball (comma or semicolon lists)
  for (const chunk of text.split(/[,;]+/)) {
    const m = chunk.trim().match(/^([A-Za-z])\s*(?:=|:|→|->|is|as)\s*(.+)$/i);
    if (m) add(m[1], m[2]);
  }

  // name every letter ... A apple B ball
  if (/\b(?:name|label|call)\s+(?:every|each)\s+letter\b/i.test(text)) {
    for (const m of text.matchAll(/\b([A-Za-z])\s+(?:is|as|→|->|:|=)\s*([^,.\n;]+)/gi)) {
      add(m[1], m[2]);
    }
  }

  // letter A say apple / for letter A say apple
  for (const m of text.matchAll(/\b(?:letter|for)\s+([A-Za-z])\s+(?:say|add|insert|call|name)\s+(.+?)(?=\s*(?:letter|for|,|\.|$))/gi)) {
    add(m[1], m[2]);
  }

  // A apple B ball C cat (space-separated pairs)
  for (const m of text.matchAll(/\b([A-Za-z])\s+([a-z][a-z0-9' -]{1,40}?)(?=\s+[A-Za-z]\s+[a-z]|\s*\.|\s*$)/gi)) {
    add(m[1], m[2]);
  }

  // when you say A say apple
  for (const m of text.matchAll(/\bwhen\s+you\s+say\s+([A-Za-z])\s+say\s+(.+?)(?=\s*when\s+you|\s*,|\s*\.|$)/gi)) {
    add(m[1], m[2]);
  }

  // name every letter of the alphabet: A is X, B is Y
  if (/\b(?:every|full|whole|entire)\s+(?:letter\s+of\s+the\s+)?alphabet\b/i.test(text)) {
    for (const m of text.matchAll(/\b([A-Za-z])\s+(?:is|as|means|should be)\s+(.+?)(?=\s*[A-Za-z]\s+(?:is|as|means)|\s*\.|$)/gi)) {
      add(m[1], m[2]);
    }
  }

  return map;
}

function applyAlphabet(text, map, ctx) {
  const maxInserts = ctx?.maxInserts ?? MAX_INSERTS;
  const protectedPhrases = ctx?.protectedPhrases || [];
  const entries = Object.entries(map);

  return text.replace(/\b(\w+)\b/g, (word, offset) => {
    if ((ctx?.count ?? 0) >= maxInserts) return word;
    if (ctx?.modifiedWords?.has(offset)) return word;
    if (isProtectedRegion(text, offset, word, protectedPhrases)) return word;

    const lower = word.toLowerCase();
    const inserts = [];

    for (const [letter, phrase] of entries) {
      if (lower.includes(letter) && !alreadyNear(text, offset, phrase)) {
        inserts.push(phrase);
      }
    }

    if (!inserts.length) return word;
    if (ctx) {
      ctx.count += 1;
      ctx.modifiedWords.add(offset);
    }
    return `${word} ${inserts.join(" ")}`;
  });
}

export default {
  id: "letter_alphabet",
  types: ["letter_alphabet"],
  phase: "insert",

  parse(text) {
    const map = parseAlphabetMap(text);
    const keys = Object.keys(map);
    if (keys.length < 2) return [];

    // Single full alphabet rule (more efficient than 26 separate rules)
    if (keys.length >= 2) {
      return [{
        type: "letter_alphabet",
        map,
        id: ruleId("alphabet", keys.sort().join("")),
      }];
    }
    return [];
  },

  describe(rule) {
    const entries = Object.entries(rule.map || {}).slice(0, 6);
    const preview = entries.map(([k, v]) => `${k.toUpperCase()}→"${v}"`).join(", ");
    const more = Object.keys(rule.map || {}).length > 6 ? ` +${Object.keys(rule.map).length - 6} more` : "";
    return `alphabet map: ${preview}${more}`;
  },

  apply(text, rule, ctx) {
    return applyAlphabet(text, rule.map || {}, ctx);
  },

  demo(rule) {
    const sample = "abc bot chat";
    return applyAlphabet(sample, rule.map || {});
  },
};

export { parseAlphabetMap, applyAlphabet };
