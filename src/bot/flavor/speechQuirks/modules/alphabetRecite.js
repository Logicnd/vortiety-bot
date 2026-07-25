import { safeReply, onCooldown } from "../../engine.js";
import { getSpeechRules } from "../state.js";
import { getGlobalLetterPrefix } from "./letterPrefix.js";

const ALPHA = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

export function isAlphabetReciteRequest(text) {
  const t = String(text || "").toLowerCase();
  if (t.length < 12) return false;
  const verb = /\b(state|list|say|name|recite)\b/.test(t);
  const letters =
    /\b(?:every|each)\s+letter\b/.test(t) ||
    /\bstate\s+every\s+letter\b/.test(t) ||
    /\bletters?\s+(?:in|of)\s+the\s+alphabet\b/.test(t) ||
    /\bname\s+every\s+letter\b/.test(t);
  const alpha = /\balphabet\b/.test(t);
  return verb && letters && alpha;
}

function buildLetterMap(rules) {
  /** @type {Record<string, string>} */
  const map = {};

  for (const rule of rules) {
    if (rule.type === "letter_insert" && rule.letter && rule.phrase) {
      map[rule.letter.toLowerCase()] = rule.phrase;
    }
    if (rule.type === "letter_alphabet" && rule.map) {
      for (const [letter, phrase] of Object.entries(rule.map)) {
        map[letter.toLowerCase()] = phrase;
      }
    }
  }

  return map;
}

export function buildAlphabetListing(rules) {
  const map = buildLetterMap(rules);
  const prefix = getGlobalLetterPrefix(rules);
  const hasSaved = Object.keys(map).length > 0;

  return ALPHA.map((letter) => {
    const name = map[letter.toLowerCase()];
    const core = hasSaved && name ? `${letter} — ${name}` : letter;
    return prefix ? `${prefix} ${core}` : core;
  }).join(hasSaved ? " · " : " ");
}

export async function tryAlphabetRecite(message, { skipCooldown = false } = {}) {
  const raw = String(message.content || "").trim();
  if (!isAlphabetReciteRequest(raw)) return false;
  if (!skipCooldown && onCooldown(message.author.id, "alphabet-recite", 12_000)) return false;

  const rules = getSpeechRules();
  const listing = buildAlphabetListing(rules);

  await safeReply(message, { content: listing.slice(0, 2000), skipFlavor: true });
  return true;
}
