export { flavorText, tryHandleSpeechQuirkRequest, isSpeechQuirkRequest, parseSpeechQuirkRequest, getSpeechRules, applySpeechQuirks } from "./handler.js";
export { getSpeechQuirkStats, clearSpeechRules, addSpeechRules } from "./state.js";
export { parseAllModules, describeRule, demoRule, applyAllRules, isQuirkRequest, isQuirkBundleWithoutPing, MODULES } from "./core/registry.js";
export { parseBundledMessage } from "./core/bundleParser.js";
