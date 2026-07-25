import { safePhrase, ruleId } from "../core/sanitize.js";

export default {
  id: "prefix_suffix",
  types: ["prefix", "suffix"],
  phase: "wrap",

  parse(text) {
    const rules = [];

    const endWith = text.match(/(?:end|finish)\s+(?:every|each)\s+(?:message|reply|sentence)\s+with\s+(.+?)(?:\.|\?|$)/i);
    if (endWith) {
      const phrase = safePhrase(endWith[1]);
      if (phrase) rules.push({ type: "suffix", phrase, id: ruleId("suffix", phrase) });
    }

    const startWith = text.match(/(?:start|begin)\s+(?:every|each)\s+(?:message|reply|sentence)\s+with\s+(.+?)(?:\.|\?|$)/i);
    if (startWith) {
      const phrase = safePhrase(startWith[1]);
      if (phrase) rules.push({ type: "prefix", phrase, id: ruleId("prefix", phrase) });
    }

    return rules;
  },

  describe(rule) {
    return rule.type === "prefix" ? `prefix: "${rule.phrase}"` : `suffix: "${rule.phrase}"`;
  },

  apply(text, rule) {
    if (rule.type === "prefix") {
      if (text.toLowerCase().startsWith(rule.phrase.toLowerCase())) return text;
      return `${rule.phrase} ${text}`;
    }
    if (text.toLowerCase().endsWith(rule.phrase.toLowerCase())) return text;
    return `${text} ${rule.phrase}`;
  },

  demo(rule) {
    return rule.type === "prefix" ? `${rule.phrase} ok noted` : `ok noted ${rule.phrase}`;
  },
};
