import { readFileSync, writeFileSync, mkdirSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_PATH = join(__dirname, "..", "..", "..", "..", "data", "speech-quirks.json");

const MAX_RULES = 48;

/** No builtin meme quirks — chat starts clean; users can still teach rules. */
const DEFAULT_RULES = [];

let cache = null;

function ensureDir() {
  mkdirSync(dirname(DATA_PATH), { recursive: true });
}

function loadRaw() {
  if (cache) return cache;
  try {
    cache = JSON.parse(readFileSync(DATA_PATH, "utf8"));
  } catch {
    cache = { enabled: true, rules: [...DEFAULT_RULES] };
  }
  if (!Array.isArray(cache.rules)) cache.rules = [...DEFAULT_RULES];
  // Drop retired albuquerque builtin if still on disk
  cache.rules = cache.rules.filter((r) => r?.id !== "word:a:albuqurque" && r?.phrase !== "albuqurque new mexico");
  return cache;
}

function saveRaw() {
  ensureDir();
  writeFileSync(DATA_PATH, `${JSON.stringify(cache, null, 2)}\n`, "utf8");
}

export function getSpeechRules() {
  const s = loadRaw();
  return s.enabled ? [...s.rules] : [];
}

export function addSpeechRules(newRules, userId = null, meta = {}) {
  const s = loadRaw();
  s.enabled = true;
  const byId = new Map(s.rules.map((r) => [r.id, r]));

  for (const rule of newRules) {
    byId.set(rule.id, {
      ...rule,
      addedAt: new Date().toISOString(),
      from: userId || "chat",
      fromName: meta.displayName || null,
    });
  }

  s.rules = [...byId.values()].slice(-MAX_RULES);
  s.history = [
    {
      at: new Date().toISOString(),
      userId,
      fromName: meta.displayName || null,
      count: newRules.length,
      types: newRules.map((r) => r.type),
    },
    ...(s.history || []),
  ].slice(0, 64);
  saveRaw();
  return s.rules;
}

export function clearSpeechRules() {
  cache = { enabled: true, rules: [...DEFAULT_RULES] };
  saveRaw();
  return cache.rules;
}

/** Drop invasive PU / letter-prefix / after_word meme stacks. */
export function purgeInvasiveSpeechRules() {
  const s = loadRaw();
  const drop = new Set(["after_word", "letter_insert", "letter_prefix", "alphabet_recite"]);
  s.rules = (s.rules || []).filter((r) => !drop.has(r.type) && r?.id !== "word:a:albuqurque");
  saveRaw();
  return s.rules;
}

export function setSpeechQuirksEnabled(enabled) {
  const s = loadRaw();
  s.enabled = !!enabled;
  saveRaw();
}

export function getSpeechQuirkStats() {
  const s = loadRaw();
  return {
    enabled: s.enabled,
    count: s.rules?.length || 0,
    rules: s.rules || [],
    history: s.history || [],
  };
}
