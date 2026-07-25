/**
 * Turn scraped chat bits into human speech — no quote dumps.
 */
import { pickFlavor } from "../../utils/flair.js";

/** Clean a raw dump snippet for speech. */
export function humanizeSnippet(text, { max = 72 } = {}) {
  let t = String(text || "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/<a?:[\w~]+:\d+>/g, "")
    .replace(/<@!?&?\d+>/g, "")
    .replace(/<#\d+>/g, "")
    .replace(/@everyone|@here/gi, "")
    .replace(/^#+\s*/gm, "")
    .replace(/\|\|[\s\S]*?\|\|/g, "")
    .replace(/[*_~`]+/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!t) return "";
  // Drop leading bot-command junk
  t = t.replace(/^\/\w+\b\s*/i, "");
  if (t.length > max) {
    const cut = t.slice(0, max);
    const sp = cut.lastIndexOf(" ");
    t = `${(sp > 24 ? cut.slice(0, sp) : cut).trim()}…`;
  }
  return t;
}

/** Topic-ish noun phrase from a snippet (for "was on about X"). */
export function topicFromSnippet(text) {
  const t = humanizeSnippet(text, { max: 48 });
  if (!t) return "that";
  // Prefer first clause
  const clause = t.split(/[.!?]| — | - /)[0].trim();
  return clause || t;
}

/**
 * Recall someone else's chat without pasting their line in quotes.
 */
export function recallAsSpeech(authorName, text, where = null) {
  const who = authorName || "someone";
  const topic = topicFromSnippet(text);
  const place = where ? ` in ${where}` : "";

  if (!topic || topic === "that") {
    return pickFlavor([
      `${who} brought that up${place}`,
      `${who} was on that wave${place}`,
      `yeah ${who} mentioned something like that${place}`,
    ]);
  }

  return pickFlavor([
    `${who} was on about ${topic}${place}`,
    `${who} brought up ${topic}${place}`,
    `reminds me of ${who} talking ${topic}${place}`,
    `${who}${place} was saying something like ${topic}`,
    `yeah — ${who} covered that${place}`,
  ]);
}

/** Soft paraphrase of a channel post / lore headline. */
export function loreAsSpeech(where, text) {
  const topic = topicFromSnippet(text);
  const spot = where || "vortex";
  if (!topic || topic === "that") {
    return pickFlavor([
      `saw something in ${spot} worth remembering`,
      `${spot} had an update — check it`,
      `been reading ${spot}`,
    ]);
  }
  return pickFlavor([
    `${spot} was about ${topic}`,
    `from ${spot}: they were covering ${topic}`,
    `been reading ${spot} — ${topic}`,
    `${spot} flagged ${topic}`,
  ]);
}

/** Recent activity without quote marks. */
export function recentAsSpeech(authorName, text) {
  const who = authorName || "someone";
  const topic = topicFromSnippet(text);
  if (!topic || topic === "that") {
    return pickFlavor([`${who} just said something`, `${who} hopped in`]);
  }
  return pickFlavor([
    `${who} just went on about ${topic}`,
    `${who} dropped ${topic}`,
    `${who} was talking ${topic}`,
  ]);
}
