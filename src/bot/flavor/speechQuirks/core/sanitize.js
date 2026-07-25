/** Shared sanitization for speech quirk modules. */
export const BLOCKED = /\b(@everyone|@here|<@|<#|discord\.gg)\b/i;
export const MAX_PHRASE = 64;
export const MAX_TRIGGER = 24;
export const MAX_INSERTS = 4;
export const MAX_OUTPUT = 1900;

export function cleanPhrase(s) {
  return String(s || "")
    .replace(/\s*(thanks|thank you|it helps|seriously|do it|please|pls|lol|af|bestie|bro)\s*\.?\s*$/i, "")
    .replace(/^["']|["']$/g, "")
    .trim()
    .slice(0, MAX_PHRASE);
}

export function cleanWord(s) {
  return String(s || "").trim().slice(0, MAX_TRIGGER);
}

export function safePhrase(phrase) {
  const p = cleanPhrase(phrase);
  if (!p || BLOCKED.test(p)) return null;
  return p;
}

export function ruleId(type, ...parts) {
  return `${type}:${parts.join(":").toLowerCase().slice(0, 120)}`;
}

export function alreadyNear(text, index, phrase) {
  const slice = text.slice(index, index + phrase.length + 24).toLowerCase();
  return slice.includes(String(phrase).toLowerCase());
}

export function collapseSpace(text) {
  return String(text || "").replace(/\s+/g, " ").trim();
}

/** Dedupe rules by id. */
export function mergeRules(existing, incoming) {
  const byId = new Map(existing.map((r) => [r.id, r]));
  for (const r of incoming) {
    if (r?.id) byId.set(r.id, r);
  }
  return [...byId.values()];
}

export function collectProtectedPhrases(rules) {
  const phrases = new Set();
  for (const rule of rules || []) {
    if (rule.phrase) phrases.add(String(rule.phrase).toLowerCase());
    if (rule.map) {
      for (const phrase of Object.values(rule.map)) {
        if (phrase) phrases.add(String(phrase).toLowerCase());
      }
    }
    if (rule.suffix) phrases.add(String(rule.suffix).toLowerCase());
  }
  return [...phrases];
}

export function isProtectedRegion(text, offset, word, protectedPhrases) {
  const lower = String(text || "").toLowerCase();
  const slice = lower.slice(Math.max(0, offset - 12), offset + word.length + 48);
  for (const phrase of protectedPhrases) {
    if (!phrase || phrase.length < 3) continue;
    if (slice.includes(phrase)) return true;
    if (word.toLowerCase().includes(phrase)) return true;
  }
  return false;
}

export function createInsertContext(rules) {
  return {
    count: 0,
    modifiedWords: new Set(),
    protectedPhrases: collectProtectedPhrases(rules),
    maxInserts: MAX_INSERTS,
  };
}
