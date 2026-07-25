/** @deprecated use speechQuirks — kept for backward-compatible imports */
export {
  flavorText,
  isSpeechQuirkRequest as isAlbuquerqueRequest,
  tryHandleSpeechQuirkRequest,
  applySpeechQuirks,
  getSpeechRules,
} from "./speechQuirks/index.js";

export const ALBUQUERQUE_TAG = "albuqurque new mexico";
