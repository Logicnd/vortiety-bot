import { mkdirSync, writeFileSync, existsSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { KNOWN_CHANNELS } from "./guild-snapshot.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

const MAX_AMOUNT = 5000;
const PAGE_SIZE = 100;

function resolveVortex07Root() {
  const fromEnv = process.env.VORTEX07_PATH?.trim();
  if (fromEnv && existsSync(fromEnv)) return fromEnv;

  const sibling = join(
    __dirname,
    "..",
    "..",
    "..",
    "..",
    "..",
    "chrome-extensions",
    "vortex07",
  );
  if (existsSync(sibling)) return sibling;

  const desktop = join(
    process.env.USERPROFILE || process.env.HOME || "",
    "Desktop",
    "chrome-extensions",
    "vortex07",
  );
  if (existsSync(desktop)) return desktop;

  return sibling;
}

export function getExtractOutputRoot() {
  return join(resolveVortex07Root(), "dev", "chat-extracts");
}

function padTime(date) {
  return date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false });
}

function formatLine(message) {
  const created = message.createdAt;
  const name = message.member?.displayName || message.author?.globalName || message.author?.username || "unknown";
  const tag = message.author?.bot ? `${name} [BOT]` : name;
  const content = String(message.content || "").trim() || (message.attachments.size ? `[${message.attachments.size} attachment(s)]` : "");
  return `[${padTime(created)}] ${tag}: ${content}`;
}

function serializeMessage(message) {
  const created = message.createdAt;
  return {
    id: message.id,
    ts: created.getTime(),
    iso: created.toISOString(),
    authorId: message.author?.id || null,
    authorTag: message.author?.tag || null,
    authorName: message.member?.displayName || message.author?.globalName || message.author?.username || null,
    content: message.content || "",
    attachments: [...message.attachments.values()].map((a) => ({
      name: a.name,
      url: a.url,
      contentType: a.contentType,
    })),
    replyTo: message.reference?.messageId || null,
    isBot: !!message.author?.bot,
  };
}

/** Fetch up to `amount` recent messages from a text channel (oldest → newest). */
export async function fetchChannelMessages(channel, amount) {
  const limit = Math.max(1, Math.min(MAX_AMOUNT, Number(amount) || 100));
  /** @type {Map<string, import('discord.js').Message>} */
  const byId = new Map();
  let before = undefined;

  while (byId.size < limit) {
    const batchSize = Math.min(PAGE_SIZE, limit - byId.size);
    const batch = await channel.messages.fetch({ limit: batchSize, before });
    if (!batch.size) break;

    for (const message of batch.values()) {
      byId.set(message.id, message);
    }

    before = batch.last()?.id;
    if (batch.size < batchSize) break;
  }

  return [...byId.values()]
    .sort((a, b) => a.createdTimestamp - b.createdTimestamp)
    .slice(-limit);
}

/**
 * Extract chat to vortex07/dev/chat-extracts/{timestamp}/
 * @returns {{ dir: string, count: number, files: string[] }}
 */
export async function extractChatToProject(channel, amount, { requestedBy = null } = {}) {
  if (!channel?.isTextBased?.()) {
    throw new Error("Channel must be text-based");
  }

  const messages = await fetchChannelMessages(channel, amount);
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const slug = channel.name?.replace(/[^\w-]+/g, "-").slice(0, 32) || "channel";
  const dir = join(getExtractOutputRoot(), `${stamp}_${slug}`);
  mkdirSync(dir, { recursive: true });

  const rows = messages.map(serializeMessage);
  const transcript = messages.map(formatLine).join("\n");

  const meta = {
    extractedAt: new Date().toISOString(),
    requestedBy,
    guildId: channel.guild?.id || null,
    guildName: channel.guild?.name || null,
    channelId: channel.id,
    channelName: channel.name,
    messageCount: rows.length,
    requestedAmount: amount,
    oldest: rows[0]?.iso || null,
    newest: rows[rows.length - 1]?.iso || null,
    outputRoot: dir,
    vortex07Root: resolveVortex07Root(),
  };

  const files = {
    "messages.json": JSON.stringify(rows, null, 2),
    "transcript.txt": `${transcript}\n`,
    "meta.json": JSON.stringify(meta, null, 2),
  };

  const written = [];
  for (const [name, body] of Object.entries(files)) {
    const path = join(dir, name);
    writeFileSync(path, body, "utf8");
    written.push(path);
  }

  return { dir, count: rows.length, files: written, meta };
}

export { KNOWN_CHANNELS, MAX_AMOUNT };
