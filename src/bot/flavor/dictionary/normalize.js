/** Strip noise, unify slang, catch typos before dictionary scan. */
const LEET = {
  "@": "a",
  "4": "a",
  "8": "b",
  "3": "e",
  "1": "i",
  "!": "i",
  "0": "o",
  "5": "s",
  "$": "s",
  "7": "t",
  "+": "t",
};

const TYPO_FIX = [
  [/robuxs/gi, "robux"],
  [/robuxx/gi, "robux"],
  [/vortext/gi, "vortex"],
  [/vortext07/gi, "vortex07"],
  [/playvortext/gi, "playvortex"],
  [/vertext/gi, "vertex"],
  [/vertcoin/gi, "vertexcoin"],
  [/discordlink/gi, "discord link"],
  [/howdoilink/gi, "how do i link"],
  [/nitroo/gi, "nitro"],
  [/guesbook/gi, "guestbook"],
  [/midnght/gi, "midnight"],
  [/econommy/gi, "economy"],
  [/sugestion/gi, "suggestion"],
  [/instal/gi, "install"],
  [/extention/gi, "extension"],
  [/chrom ext/gi, "chrome ext"],
];

const FILLER =
  /\b(uhm+|um+|uh+|like|literally|basically|actually|honestly|ngl|tbh|imo|idk|bruh|bro|dude|pls|plz|please)\b/gi;

export function normalizeMessage(raw) {
  let t = String(raw || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/<@[!&]?\d+>/g, " ")
    .replace(/<#\d+>/g, " ")
    .replace(/<a?:\w+:\d+>/g, " ")
    .replace(/[^\w\s'!?$.-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  for (const [re, rep] of TYPO_FIX) t = t.replace(re, rep);

  // light leet on token boundaries
  t = t
    .split(" ")
    .map((w) => {
      if (w.length < 4) return w;
      return w.replace(/[@481!057$+]/g, (c) => LEET[c] || c);
    })
    .join(" ");

  return t;
}

export function tokenize(normalized) {
  return normalized.split(/\s+/).filter(Boolean);
}

export function hasPhrase(text, phrase) {
  if (!phrase) return false;
  const p = phrase.toLowerCase().trim();
  if (p.includes(" ")) return text.includes(p);
  const re = new RegExp(`\\b${escapeRe(p)}\\b`, "i");
  return re.test(text);
}

export function countPhraseHits(text, phrases) {
  let hits = 0;
  const matched = [];
  for (const p of phrases) {
    if (hasPhrase(text, p)) {
      hits += 1;
      matched.push(p);
    }
  }
  return { hits, matched };
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function stripFiller(normalized) {
  return normalized.replace(FILLER, " ").replace(/\s+/g, " ").trim();
}

export function isQuestion(text) {
  return (
    text.includes("?") ||
    /^(how|what|where|when|why|can|could|does|do|is|are|will|would|should)\b/i.test(text)
  );
}

export function isComplaint(text) {
  return isRealBugReport(text) || /\b(help me|stuck)\b/i.test(text);
}

/** Venting "smh broken" ≠ bug report. Need real product context or a clear ask. */
export function isVent(text) {
  const t = text.trim();
  if (/^(smh|ugh|bruh|lol|lmao|bro|nah|damn|wtf|ffs|ok and|my bad)\b/i.test(t) && tokenize(t).length <= 8) {
    return true;
  }
  if (/\b(broken bot|bot broken|you're broken|youre broken|broken af)\b/i.test(t) && !/\b(extension|vortex|link)\b/i.test(t)) {
    return true;
  }
  return false;
}

export function isRealBugReport(text) {
  if (isVent(text)) return false;

  const bugWord =
    /\b(bug|broken|crash|crashed|error|glitch|not working|doesnt work|doesn't work|white screen|blank page)\b/i;
  if (!bugWord.test(text)) return false;

  if (/\bbug report\b/i.test(text)) return true;

  const productCtx =
    /\b(extension|vortex|vortex07|playvortex|ui|layout|page|site|chrome|vortality|link|economy|daily|theme|profile|guestbook|install|catalog|search|forum)\b/i;

  if (productCtx.test(text)) return true;
  if (isQuestion(text) && bugWord.test(text)) return true;

  // "how do i fix X broken" style
  if (/\b(fix|repro|reproduce|steps|screenshot|report)\b/i.test(text)) return true;

  return false;
}

export function isHype(text) {
  return /\b(fire|goes hard|clean|W|based|goated|peak|insane|crazy|drip|ate|valid)\b/i.test(text);
}

export function isRant(text) {
  const words = tokenize(text);
  return words.length >= 35 || (text.match(/!/g) || []).length >= 3;
}
