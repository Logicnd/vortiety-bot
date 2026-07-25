/**
 * Plugin registry — each module exports:
 *   id, phase, parse(text), describe(rule), apply(text, rule), demo(rule)
 *
 * phase order: normalize → transform → insert → word_wrap → wrap
 */
import letterInsert from "../modules/letterInsert.js";
import letterPrefix from "../modules/letterPrefix.js";
import letterAlphabet from "../modules/letterAlphabet.js";
import letterReplace from "../modules/letterReplace.js";
import afterWord from "../modules/afterWord.js";
import vowelMap from "../modules/vowelMap.js";
import vowelReplace from "../modules/vowelReplace.js";
import consonantMap from "../modules/consonantMap.js";
import prefixSuffix from "../modules/prefixSuffix.js";
import wordSuffix from "../modules/wordSuffix.js";
import doubleLetters from "../modules/doubleLetters.js";
import wordSwap from "../modules/wordSwap.js";
import stutter from "../modules/stutter.js";
import caseShift from "../modules/caseShift.js";
import { createInsertContext, MAX_OUTPUT } from "./sanitize.js";

export const MODULES = [
  vowelMap,
  vowelReplace,
  consonantMap,
  letterReplace,
  doubleLetters,
  caseShift,
  stutter,
  wordSwap,
  letterAlphabet,
  letterInsert,
  letterPrefix,
  afterWord,
  wordSuffix,
  prefixSuffix,
];

const PHASES = ["normalize", "transform", "insert", "word_wrap", "wrap"];

const byType = Object.fromEntries(MODULES.flatMap((m) => (m.types || [m.id]).map((t) => [t, m])));

export function parseAllModules(text) {
  const rules = [];
  const seen = new Set();
  for (const mod of MODULES) {
    if (!mod.parse) continue;
    for (const rule of mod.parse(text)) {
      const key = rule.id || JSON.stringify(rule);
      if (seen.has(key)) continue;
      seen.add(key);
      rules.push(rule);
    }
  }
  return rules;
}

export function describeRule(rule) {
  const mod = byType[rule.type];
  if (mod?.describe) return mod.describe(rule);
  return rule.type;
}

export function demoRule(rule) {
  const mod = byType[rule.type];
  if (mod?.demo) return mod.demo(rule);
  return "ok noted";
}

export function applyAllRules(text, rules) {
  if (!text || !rules?.length) return text;

  const insertCtx = createInsertContext(rules);
  let out = text;

  for (const phase of PHASES) {
    const phaseRules = rules.filter((r) => {
      const mod = byType[r.type];
      return (mod?.phase || "insert") === phase;
    });
    for (const rule of phaseRules) {
      const mod = byType[rule.type];
      if (!mod?.apply) continue;
      out = phase === "insert" ? mod.apply(out, rule, insertCtx) : mod.apply(out, rule);
    }
  }

  for (const rule of rules) {
    const mod = byType[rule.type];
    if (!mod?.apply || PHASES.includes(mod.phase)) continue;
    out = mod.apply(out, rule);
  }

  out = collapseSpace(out);
  if (out.length > MAX_OUTPUT) out = `${out.slice(0, MAX_OUTPUT - 3)}...`;
  return out;
}

function collapseSpace(s) {
  return String(s || "").replace(/\s+/g, " ").trim();
}

export function isQuirkRequest(text) {
  const t = String(text || "").toLowerCase();
  if (t.length < 10) return false;

  const intent =
    /\b(can you|could you|please|pls|seriously|do it|every time|when you|whenever|after the word|after (?:any|every) word|(?:any|every) word|change every|replace every|replace all|swap every|name every|state every letter|for each letter|for every letter|alphabet|the letter|you must|must say|helps? me understand|would be appreciated|do those|2 letters|letters p and u|at the start of every letter|beginning of every letter|start of every letter)\b/.test(t) ||
    /\b(helps? me read|helps? alot|helps? a lot|it helps|it'?ll be funny|lock in)\b/.test(t) ||
    /\b(?:[a-z])\s+(?:and|&)\s+(?:[a-z])\b/.test(t) ||
    (/\bpu\b/.test(t) && /\b(?:add|after|suffix)\b/.test(t));

  const target =
    /\b(say|add|insert|replace|change|letter|vowel|consonant|word|when you talk|when you type|call|name|rename|state|list|recite|letters|pu)\b/.test(t);

  const listAlpha = (t.match(/\b[a-zA-Z]\s*(?:=|:|is|→|->)\s*\w+/gi) || []).length >= 3;

  return (intent && target) || listAlpha;
}

/** Wall-of-text quirk bundles without @bot — "You must say…" lists, numbered rules, etc. */
export function isQuirkBundleWithoutPing(text) {
  const t = String(text || "").toLowerCase();
  if (t.length < 12) return false;
  if (/\byou\s+must\b/.test(t) && parseAllModules(text).length > 0) return true;
  if (/\bplease\s+do\s+those\b/.test(t) && isQuirkRequest(text)) return true;
  return false;
}
