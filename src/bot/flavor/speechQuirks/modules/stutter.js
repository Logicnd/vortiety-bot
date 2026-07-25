import { safePhrase, ruleId } from "../core/sanitize.js";

export default {
  id: "stutter",
  types: ["stutter"],
  phase: "transform",

  parse(text) {
    if (/\b(?:stutter|st-st-stutter)\s+(?:every|all)\s+words?\b/i.test(text)) {
      return [{ type: "stutter", id: "stutter:all" }];
    }
    return [];
  },

  describe() {
    return "stutter every word";
  },

  apply(text) {
    return text.replace(/\b(\w)(\w*)\b/g, (_, first, rest) => `${first}-${first}${first}${rest}`);
  },

  demo() {
    return "based bot talking".replace(/\b(\w)(\w*)\b/g, (_, first, rest) => `${first}-${first}${first}${rest}`);
  },
};
