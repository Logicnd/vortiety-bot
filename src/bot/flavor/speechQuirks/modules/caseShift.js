import { ruleId } from "../core/sanitize.js";

export default {
  id: "case_shift",
  types: ["uppercase", "lowercase", "alternating"],
  phase: "transform",

  parse(text) {
    const rules = [];
    if (/\b(?:type|talk|write|say)\s+(?:in\s+)?all\s+caps\b/i.test(text) || /\beverything\s+caps\b/i.test(text)) {
      rules.push({ type: "uppercase", id: "case:upper" });
    }
    if (/\b(?:type|talk|write|say)\s+(?:in\s+)?all\s+lowercase\b/i.test(text) || /\beverything\s+lowercase\b/i.test(text)) {
      rules.push({ type: "lowercase", id: "case:lower" });
    }
    if (/\balternating\s+case\b/i.test(text) || /\bSpOnGeBoB\b/i.test(text) || /\bspongebob\s+case\b/i.test(text)) {
      rules.push({ type: "alternating", id: "case:alt" });
    }
    return rules;
  },

  describe(rule) {
    if (rule.type === "uppercase") return "ALL CAPS mode";
    if (rule.type === "lowercase") return "all lowercase mode";
    return "aLtErNaTiNg CaSe";
  },

  apply(text, rule) {
    if (rule.type === "uppercase") return text.toUpperCase();
    if (rule.type === "lowercase") return text.toLowerCase();
    let up = false;
    return text
      .split("")
      .map((c) => {
        if (!/[a-zA-Z]/.test(c)) return c;
        up = !up;
        return up ? c.toUpperCase() : c.toLowerCase();
      })
      .join("");
  },

  demo(rule) {
    const sample = "based bot talking";
    if (rule.type === "uppercase") return sample.toUpperCase();
    if (rule.type === "lowercase") return sample.toLowerCase();
    let up = false;
    return sample.split("").map((c) => {
      if (!/[a-zA-Z]/.test(c)) return c;
      up = !up;
      return up ? c.toUpperCase() : c.toLowerCase();
    }).join("");
  },
};
