/** Inverted term index for fast 10k+ dictionary scans. */
import { hasPhrase } from "./normalize.js";

const regexCache = new Map();

function wordRegex(word) {
  let re = regexCache.get(word);
  if (!re) {
    const esc = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    re = new RegExp(`\\b${esc}\\b`, "i");
    regexCache.set(word, re);
  }
  return re;
}

/**
 * @param {Record<string, string[]>} bulkByLexicon lexiconId → terms
 */
export function buildTermIndex(bulkByLexicon) {
  /** @type {Map<string, Array<{ lexId: string, term: string }>>} */
  const singleWord = new Map();
  /** @type {Array<{ lexId: string, term: string, first: string }>} */
  const multiWord = [];

  for (const [lexId, terms] of Object.entries(bulkByLexicon)) {
    for (const raw of terms) {
      const term = String(raw || "").toLowerCase().trim();
      if (!term || term.length > 80) continue;
      if (term.includes(" ")) {
        multiWord.push({ lexId, term, first: term.split(/\s+/)[0] });
      } else {
        if (!singleWord.has(term)) singleWord.set(term, []);
        singleWord.get(term).push({ lexId, term });
      }
    }
  }

  return { singleWord, multiWord };
}

/**
 * Fast phrase hit scan against inverted index.
 * @returns {Map<string, { hits: number, matched: string[] }>}
 */
export function scanIndexedTerms(normalized, index) {
  /** @type {Map<string, { hits: number, matched: string[] }>} */
  const byLex = new Map();
  const tokens = normalized.split(/\s+/).filter(Boolean);
  const tokenSet = new Set(tokens);

  for (const tok of tokens) {
    const entries = index.singleWord.get(tok);
    if (!entries) continue;
    for (const { lexId, term } of entries) {
      if (!wordRegex(term).test(normalized)) continue;
      let bucket = byLex.get(lexId);
      if (!bucket) {
        bucket = { hits: 0, matched: [] };
        byLex.set(lexId, bucket);
      }
      if (!bucket.matched.includes(term)) {
        bucket.hits += 1;
        bucket.matched.push(term);
      }
    }
  }

  for (const { lexId, term, first } of index.multiWord) {
    if (!tokenSet.has(first) && !normalized.includes(term)) continue;
    if (!hasPhrase(normalized, term)) continue;
    let bucket = byLex.get(lexId);
    if (!bucket) {
      bucket = { hits: 0, matched: [] };
      byLex.set(lexId, bucket);
    }
    if (!bucket.matched.includes(term)) {
      bucket.hits += 1;
      bucket.matched.push(term);
    }
  }

  return byLex;
}

export function indexStats(index) {
  return {
    singleWords: index.singleWord.size,
    multiPhrases: index.multiWord.length,
    total: index.singleWord.size + index.multiWord.length,
  };
}
