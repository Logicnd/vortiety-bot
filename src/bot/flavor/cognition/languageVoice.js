/**
 * Language voice — reply language + word glossary (persists).
 * Examples: speak russian · always say hi as привет · translate to russian: …
 */
import { readJsonFile, writeJsonFile } from "./persist.js";

const FILE = "language-voice.json";
const MAX_GLOSSARY = 80;

/** @type {Record<string, { code: string, label: string, native: string }>} */
export const LANGS = {
  en: { code: "en", label: "English", native: "English" },
  ru: { code: "ru", label: "Russian", native: "русский" },
  es: { code: "es", label: "Spanish", native: "español" },
  pt: { code: "pt", label: "Portuguese", native: "português" },
  fr: { code: "fr", label: "French", native: "français" },
  de: { code: "de", label: "German", native: "Deutsch" },
  uk: { code: "uk", label: "Ukrainian", native: "українська" },
  pl: { code: "pl", label: "Polish", native: "polski" },
  ja: { code: "ja", label: "Japanese", native: "日本語" },
  ko: { code: "ko", label: "Korean", native: "한국어" },
  zh: { code: "zh", label: "Chinese", native: "中文" },
  ar: { code: "ar", label: "Arabic", native: "العربية" },
  tr: { code: "tr", label: "Turkish", native: "Türkçe" },
  it: { code: "it", label: "Italian", native: "italiano" },
};

const ALIASES = {
  english: "en",
  en: "en",
  eng: "en",
  russian: "ru",
  ru: "ru",
  rus: "ru",
  "русский": "ru",
  "русском": "ru",
  "по-русски": "ru",
  spanish: "es",
  espanol: "es",
  español: "es",
  es: "es",
  portuguese: "pt",
  portugese: "pt",
  pt: "pt",
  french: "fr",
  fr: "fr",
  german: "de",
  de: "de",
  deutsch: "de",
  ukrainian: "uk",
  uk: "uk",
  "українська": "uk",
  polish: "pl",
  pl: "pl",
  japanese: "ja",
  ja: "ja",
  korean: "ko",
  ko: "ko",
  chinese: "zh",
  zh: "zh",
  arabic: "ar",
  ar: "ar",
  turkish: "tr",
  tr: "tr",
  italian: "it",
  it: "it",
};

/** Short canned → Russian when reply language is ru (local lines without Gemini). */
const RU_PHRASEBOOK = {
  "yeah?": "да?",
  what: "чо",
  sup: "здарова",
  "whats good": "как дела",
  yo: "йоу",
  wsg: "здарова",
  hm: "хм",
  "hm?": "хм?",
  "yes?": "да?",
  "im here": "я тут",
  "i'm here": "я тут",
  present: "на месте",
  "you rang": "звали?",
  "talk to me": "говори",
  listening: "слушаю",
  "say it": "говори",
  "go on": "дальше",
  "hit me": "давай",
  fr: "реально",
  bet: "го",
  true: "факт",
  real: "реально",
  ok: "ок",
  "hey {name}": "привет {name}",
  "yo {name}": "йоу {name}",
  "sup {name}": "здарова {name}",
  "gm {name}": "доброе {name}",
  "morning {name}": "доброе утро {name}",
  "hi {name}": "привет {name}",
  "wsg {name}": "здарова {name}",
  "bodyguard protects owners not randoms": "телохранитель защищает владельцев, не рандомов",
  "i only take bodyguard orders from masters + admins":
    "приказы телохранителю дают только мастера и админы",
  "on it boss": "есть, босс",
  "already watching": "уже на чеку",
  "say the word": "скажи слово",
};

function load() {
  const data = readJsonFile(FILE, { language: "en", glossary: [] });
  if (!data.glossary) data.glossary = [];
  if (!data.language) data.language = "en";
  return data;
}

function save(data) {
  writeJsonFile(FILE, data);
}

export function resolveLangCode(raw) {
  const key = String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/^по[-\s]?/, "");
  return ALIASES[key] || (LANGS[key] ? key : null);
}

export function getReplyLanguage() {
  const code = load().language || "en";
  return LANGS[code] || LANGS.en;
}

export function setReplyLanguage(codeOrName) {
  const code = resolveLangCode(codeOrName);
  if (!code || !LANGS[code]) return null;
  const data = load();
  data.language = code;
  data.updatedAt = new Date().toISOString();
  save(data);
  return LANGS[code];
}

export function listGlossary() {
  return load().glossary || [];
}

export function addGlossaryEntry(from, to, { by = null, byName = null, lang = null } = {}) {
  const src = String(from || "").trim().slice(0, 64);
  const dst = String(to || "").trim().slice(0, 64);
  if (!src || !dst) return null;
  const data = load();
  const id = `g_${src.toLowerCase()}`;
  data.glossary = [
    {
      id,
      from: src,
      to: dst,
      lang: lang || null,
      by,
      byName,
      at: new Date().toISOString(),
    },
    ...(data.glossary || []).filter((g) => g.id !== id && g.from.toLowerCase() !== src.toLowerCase()),
  ].slice(0, MAX_GLOSSARY);
  save(data);
  return data.glossary[0];
}

export function removeGlossaryEntry(query) {
  const data = load();
  const q = String(query || "").toLowerCase().trim();
  const before = data.glossary?.length || 0;
  data.glossary = (data.glossary || []).filter(
    (g) => g.id !== query && g.from.toLowerCase() !== q && !g.from.toLowerCase().includes(q),
  );
  save(data);
  return before - (data.glossary.length || 0);
}

export function clearGlossary() {
  const data = load();
  const n = data.glossary?.length || 0;
  data.glossary = [];
  save(data);
  return n;
}

export function languageStatusLine() {
  const lang = getReplyLanguage();
  const gloss = listGlossary();
  const samples = gloss
    .slice(0, 6)
    .map((g) => `**${g.from}** → **${g.to}**`)
    .join(", ");
  return [
    `reply language: **${lang.label}** (${lang.native}) \`${lang.code}\``,
    gloss.length
      ? `word map (${gloss.length}): ${samples}${gloss.length > 6 ? "…" : ""}`
      : "word map: empty — teach with `always say hi as привет`",
  ].join("\n");
}

/** Gemini / planner system add-on. */
export function languageSystemAddon() {
  const lang = getReplyLanguage();
  const gloss = listGlossary().slice(0, 24);
  const bits = [];

  if (lang.code !== "en") {
    bits.push(
      `LANGUAGE: Reply primarily in ${lang.label} (${lang.native}). Keep Discord mentions (<#id>, display names) intact. Slang ok. Don't translate channel/role ids.`,
    );
  } else {
    bits.push(`LANGUAGE: Reply in casual English unless the user writes in another language — then match them.`);
  }

  if (gloss.length) {
    bits.push(
      `WORD GLOSSARY (always prefer these spellings/words when relevant):\n` +
        gloss.map((g) => `- "${g.from}" → "${g.to}"`).join("\n"),
    );
  }

  return bits.join("\n");
}

function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Apply glossary to outgoing text (unicode-safe-ish). */
export function applyGlossary(text) {
  let out = String(text || "");
  const gloss = listGlossary();
  if (!gloss.length) return out;

  // Longer keys first so multi-word wins
  const sorted = [...gloss].sort((a, b) => b.from.length - a.from.length);
  for (const g of sorted) {
    const from = g.from;
    if (!from) continue;
    const re = new RegExp(`(?<![\\p{L}\\p{N}_])${escapeRegExp(from)}(?![\\p{L}\\p{N}_])`, "giu");
    out = out.replace(re, g.to);
  }
  return out;
}

/** When reply language is Russian, swap known short canned English lines. */
export function applyPhrasebook(text) {
  const lang = getReplyLanguage();
  if (lang.code !== "ru") return text;
  const raw = String(text || "").trim();
  const key = raw.toLowerCase();
  if (RU_PHRASEBOOK[key]) return RU_PHRASEBOOK[key];

  // Template forms with a trailing name token
  for (const [en, ru] of Object.entries(RU_PHRASEBOOK)) {
    if (!en.includes("{name}")) continue;
    const prefix = en.replace("{name}", "").trim().toLowerCase();
    if (key.startsWith(prefix) && key.length > prefix.length) {
      const name = raw.slice(prefix.length).trim();
      return ru.replace("{name}", name);
    }
  }
  return text;
}

/** Full outgoing transform for language voice. */
export function applyLanguageVoice(text) {
  return applyGlossary(applyPhrasebook(text));
}
