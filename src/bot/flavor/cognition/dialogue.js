/**
 * Multi-turn dialogue memory — keeps follow-ups from falling into dumb BOT_PING.
 */
const sessions = new Map();

const SESSION_TTL_MS = 8 * 60_000;
const MAX_TURNS = 12;

function prune() {
  const now = Date.now();
  for (const [id, s] of sessions) {
    if (now - s.updatedAt > SESSION_TTL_MS) sessions.delete(id);
  }
  if (sessions.size > 400) {
    const oldest = [...sessions.entries()].sort((a, b) => a[1].updatedAt - b[1].updatedAt);
    for (const [id] of oldest.slice(0, sessions.size - 300)) sessions.delete(id);
  }
}

function emptySession(userId) {
  return {
    userId,
    turns: [],
    lastIntent: null,
    lastEntity: null,
    lastBotLine: null,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

export function getDialogue(userId) {
  prune();
  return sessions.get(userId) || null;
}

export function isActiveDialogue(userId, withinMs = SESSION_TTL_MS) {
  const s = sessions.get(userId);
  if (!s) return false;
  return Date.now() - s.updatedAt < withinMs;
}

export function touchDialogue(userId, { userText, botText, intent, entity } = {}) {
  prune();
  const s = sessions.get(userId) || emptySession(userId);

  if (userText) {
    s.turns.push({ role: "user", text: String(userText).slice(0, 240), at: Date.now() });
  }
  if (botText) {
    s.turns.push({ role: "bot", text: String(botText).slice(0, 240), at: Date.now() });
    s.lastBotLine = String(botText).slice(0, 240);
  }
  if (intent) s.lastIntent = intent;
  if (entity) s.lastEntity = entity;
  if (s.turns.length > MAX_TURNS) s.turns = s.turns.slice(-MAX_TURNS);
  s.updatedAt = Date.now();
  sessions.set(userId, s);
  return s;
}

export function classifyBanter(text) {
  const t = String(text || "").toLowerCase().trim();
  if (!t) return null;
  if (/^(nah|no|nope|nuh uh|wrong|false|cap|lie|liar)$/i.test(t)) return "deny";
  if (/^(yeah|yea|yep|yes|true|fr|real|bet|facts|ok|k|mhm|alright)$/i.test(t)) return "agree";
  if (/^(lol|lmao|haha|hehe|bro|💀|😭)$/i.test(t)) return "laugh";
  if (/clever|smart|based|w bot|good bot|nice|fair|impressive/i.test(t)) return "praise";
  if (/stupid|dumb|bad bot|l bot|mid|trash|shut/i.test(t)) return "roast";
  if (/^(what|huh|hm+|explain|how)$/i.test(t)) return "clarify";
  if (/you sure|sure did|of course|obviously/i.test(t)) return "tease";
  return null;
}
