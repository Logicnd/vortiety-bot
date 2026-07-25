/**
 * Channel digests — dump transcript + optional Gemini polish.
 */
import { existsSync, readdirSync, readFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { generateGeminiText } from "./gemini.js";
import { ch, prettyName } from "./mentions.js";
import { KNOWN_CHANNELS } from "../../lib/guild-snapshot.js";
import { loadGuildChannels } from "./memoryBank.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const CHATS = join(__dirname, "..", "..", "..", "..", "data", "temp", "memory", "chats");

function readJson(path, fallback = null) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return fallback;
  }
}

export function resolveChannelId(query, guild = null) {
  const q = String(query || "").trim();
  const snow = q.match(/\b(\d{17,20})\b/);
  if (snow) return snow[1];

  const mention = q.match(/<#(\d{17,20})>/);
  if (mention) return mention[1];

  const lower = q.toLowerCase().replace(/^#/, "");
  for (const [name, id] of Object.entries(KNOWN_CHANNELS)) {
    if (name === lower || name.includes(lower) || lower.includes(name)) return id;
  }

  const { channels = [] } = loadGuildChannels();
  const hit = channels.find(
    (c) =>
      prettyName(c.name).toLowerCase() === lower ||
      prettyName(c.name).toLowerCase().includes(lower),
  );
  if (hit) return hit.id;

  if (guild?.channels?.cache) {
    const live = [...guild.channels.cache.values()].find(
      (c) => prettyName(c.name).toLowerCase() === lower || prettyName(c.name).toLowerCase().includes(lower),
    );
    if (live) return live.id;
  }

  return null;
}

function loadChannelMessages(channelId, limit = 80) {
  if (!existsSync(CHATS)) return [];
  const folder = readdirSync(CHATS, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .find((n) => n.startsWith(`${channelId}_`));

  if (!folder) return [];
  const rows = readJson(join(CHATS, folder, "messages.json"), []) || [];
  return rows.filter((m) => !m.isBot && m.content?.trim()).slice(-limit);
}

export async function buildChannelDigest(channelId, { ai = true } = {}) {
  const rows = loadChannelMessages(channelId, 100);
  const mention = ch(channelId) || channelId;

  if (!rows.length) {
    return {
      ok: false,
      text: `no dump yet for ${mention} — run \`/guildmind\` first`,
      count: 0,
    };
  }

  const speakers = new Map();
  for (const m of rows) {
    const name = m.authorName || "someone";
    speakers.set(name, (speakers.get(name) || 0) + 1);
  }
  const top = [...speakers.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([n, c]) => `${n} (${c})`)
    .join(", ");

  const transcript = rows
    .slice(-40)
    .map((m) => `${m.authorName}: ${String(m.content).slice(0, 140)}`)
    .join("\n");

  let summary = null;
  if (ai) {
    summary = await generateGeminiText(
      `Summarize this Discord channel dump in 4-6 casual short bullets for the server owner. No fake pings. No "as an AI". Channel: ${mention}\n\nTRANSCRIPT:\n${transcript}`,
      {
        system:
          "You write tight Discord digests. Casual. Factual. Use names not <@ids>. Max ~500 chars.",
        maxTokens: 220,
        temperature: 0.5,
      },
    );
  }

  const local = [
    `**digest** ${mention} · ${rows.length} human msgs in dump`,
    `loud: ${top || "n/a"}`,
    summary || `latest: ${rows[rows.length - 1]?.authorName}: "${String(rows[rows.length - 1]?.content || "").slice(0, 80)}"`,
  ].join("\n");

  return { ok: true, text: local.slice(0, 1900), count: rows.length, summary };
}
