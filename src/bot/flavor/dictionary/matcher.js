import {
  normalizeMessage,
  hasPhrase,
  isQuestion,
  isComplaint,
  isRealBugReport,
  isRant,
} from "./normalize.js";
import { SCAM_LEXICON, PHISH_LEXICON, DRAMA_LEXICON } from "./lexicon/scams.js";
import { RETRO_LEXICON, MYTH_LEXICON } from "./lexicon/retro.js";
import { ECONOMY_LEXICON, LINK_LEXICON } from "./lexicon/economy.js";
import { EXTENSION_LEXICON, INSTALL_LEXICON } from "./lexicon/extension.js";
import {
  GREET_LEXICON,
  SOCIAL_LEXICON,
  LAUGH_LEXICON,
  WHO_LEXICON,
  ADMIN_JOKE_LEXICON,
  CAPS_LEXICON,
  MASTER_GOOD_LEXICON,
  MASTER_OVERRIDE_LEXICON,
  MASTER_STATUS_LEXICON,
  MASTER_BODYGUARD_LEXICON,
  BOT_MENTION_LEXICON,
} from "./lexicon/social.js";
import {
  BUG_LEXICON,
  SUGGEST_LEXICON,
  SHOWCASE_LEXICON,
  LEAK_LEXICON,
  UPDATE_LEXICON,
  RULES_LEXICON,
  RANT_LEXICON,
} from "./lexicon/help.js";
import { isAllCaps, mentionsBot } from "../engine.js";
import { BULK_TERMS, BULK_TERM_COUNT } from "./generated/bulk.js";
import { buildTermIndex, scanIndexedTerms, indexStats } from "./termIndex.js";

export const ALL_LEXICONS = [
  SCAM_LEXICON,
  PHISH_LEXICON,
  DRAMA_LEXICON,
  RETRO_LEXICON,
  MYTH_LEXICON,
  ECONOMY_LEXICON,
  LINK_LEXICON,
  EXTENSION_LEXICON,
  INSTALL_LEXICON,
  GREET_LEXICON,
  SOCIAL_LEXICON,
  LAUGH_LEXICON,
  WHO_LEXICON,
  ADMIN_JOKE_LEXICON,
  CAPS_LEXICON,
  BUG_LEXICON,
  SUGGEST_LEXICON,
  SHOWCASE_LEXICON,
  LEAK_LEXICON,
  UPDATE_LEXICON,
  RULES_LEXICON,
  RANT_LEXICON,
  MASTER_GOOD_LEXICON,
  MASTER_OVERRIDE_LEXICON,
  MASTER_STATUS_LEXICON,
  MASTER_BODYGUARD_LEXICON,
  BOT_MENTION_LEXICON,
];

const byId = Object.fromEntries(ALL_LEXICONS.map((l) => [l.id, l]));
const TERM_INDEX = buildTermIndex(BULK_TERMS);
const INDEX_STATS = indexStats(TERM_INDEX);

/** Lexicons that use detectors instead of bulk term index. */
const DETECTOR_LEXICONS = ALL_LEXICONS.filter(
  (l) => l.detectBotMention || l.detectCaps || l.detectRant || l.matchRaw,
);

function scoreFromHits(lex, matched, normalized) {
  const hits = matched.length;
  if (!hits) return null;

  let score = lex.weight * Math.min(hits, 6);
  if (matched.some((m) => m.includes(" "))) score += 0.35 * Math.min(hits, 4);
  if (isQuestion(normalized)) score += 0.15;
  if (isComplaint(normalized) && ["bug", "link", "install"].includes(lex.id)) score += 0.4;

  return {
    id: lex.id,
    score,
    hits: matched.slice(0, 8),
    lex,
    meta: {
      question: isQuestion(normalized),
      complaint: isRealBugReport(normalized),
    },
  };
}

function scoreDetectorLexicon(lex, ctx) {
  const { normalized, raw, message, isMaster } = ctx;

  if (lex.masterOnly && !isMaster) return null;
  if (lex.maxLength && normalized.length > lex.maxLength) return null;

  if (lex.detectBotMention) {
    if (!mentionsBot(message)) return null;
    return { id: lex.id, score: lex.weight * 2, hits: ["@bot"], lex, meta: {} };
  }

  if (lex.detectCaps) {
    if (!isAllCaps(raw)) return null;
    return { id: lex.id, score: lex.weight * 1.2, hits: ["CAPS"], lex, meta: {} };
  }

  if (lex.detectRant) {
    if (!isRant(normalized)) return null;
    return { id: lex.id, score: lex.weight, hits: ["rant"], lex, meta: { rant: true } };
  }

  if (lex.matchRaw) {
    const r = raw.trim().toLowerCase();
    const rawTerms = lex.terms || [];
    for (const t of rawTerms) {
      const tl = t.toLowerCase();
      if (r === tl || r.startsWith(`${tl} `) || r.startsWith(tl)) {
        return { id: lex.id, score: lex.weight * 2, hits: [t], lex, meta: {} };
      }
    }
    return null;
  }

  return null;
}

export function getLexicon(id) {
  return byId[id] || null;
}

/**
 * Scan message against full dictionary — indexed 30k+ terms + detector lexicons.
 * @param {import('discord.js').Message} message
 * @param {{ isMaster?: boolean }} opts
 */
export function scanDictionary(message, opts = {}) {
  const raw = String(message.content || "");
  const normalized = normalizeMessage(raw);
  const ctx = {
    raw,
    normalized,
    message,
    isMaster: !!opts.isMaster,
    isStaff: !!opts.isStaff,
    tier: opts.tier || "member",
  };

  const results = [];
  const indexedHits = scanIndexedTerms(normalized, TERM_INDEX);

  for (const [lexId, { matched }] of indexedHits) {
    const lex = byId[lexId];
    if (!lex) continue;
    if (lex.masterOnly && !ctx.isMaster) continue;
    if (lex.maxLength && normalized.length > lex.maxLength) continue;
    const hit = scoreFromHits(lex, matched, normalized);
    if (hit) results.push(hit);
  }

  for (const lex of DETECTOR_LEXICONS) {
    const hit = scoreDetectorLexicon(lex, ctx);
    if (hit) results.push(hit);
  }

  results.sort((a, b) => b.score - a.score);
  return { normalized, results, top: results[0] || null };
}

export function quickHas(normalized, lexiconId) {
  const lex = getLexicon(lexiconId);
  if (!lex) return false;
  const bulk = BULK_TERMS[lexiconId];
  if (bulk?.length) return bulk.some((t) => hasPhrase(normalized, t));
  return (lex.terms || []).some((t) => hasPhrase(normalized, t));
}

export function lexiconStats() {
  let handTerms = 0;
  for (const l of ALL_LEXICONS) handTerms += (l.terms || []).length;
  return {
    lexicons: ALL_LEXICONS.length,
    terms: BULK_TERM_COUNT || handTerms,
    handTerms,
    bulkTerms: BULK_TERM_COUNT,
    indexSingle: INDEX_STATS.singleWords,
    indexMulti: INDEX_STATS.multiPhrases,
  };
}
