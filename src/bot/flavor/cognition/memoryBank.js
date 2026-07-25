/**
 * Disk memory bank — temp dump tree the bot reads for cognitive replies.
 *
 * Layout:
 *   data/temp/memory/
 *     index.json
 *     guild/inventory.json | roles.json | channels.json | members.json
 *     chats/{channelId}_{slug}/messages.json | transcript.txt | meta.json
 *     topics/hot.json
 */
import {
  mkdirSync,
  writeFileSync,
  readFileSync,
  existsSync,
  readdirSync,
  rmSync,
} from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const MEMORY_ROOT = join(__dirname, "..", "..", "..", "..", "data", "temp", "memory");

const MAX_CHAT_FOLDERS = 48;
const MAX_INDEX_SNIPPETS = 80;
const MAX_HOT_TOPICS = 24;

export function getMemoryRoot() {
  return MEMORY_ROOT;
}

function ensureTree() {
  for (const sub of ["", "guild", "chats", "topics"]) {
    mkdirSync(join(MEMORY_ROOT, sub), { recursive: true });
  }
}

function writeJson(path, data) {
  ensureTree();
  writeFileSync(path, `${JSON.stringify(data, null, 2)}\n`, "utf8");
}

function readJson(path, fallback = null) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return fallback;
  }
}

export function loadMemoryIndex() {
  return (
    readJson(join(MEMORY_ROOT, "index.json"), null) || {
      updatedAt: null,
      guildId: null,
      guildName: null,
      channelCount: 0,
      roleCount: 0,
      memberCount: 0,
      chatDumps: 0,
      recentSnippets: [],
      scanMs: 0,
    }
  );
}

export function saveMemoryIndex(partial) {
  const prev = loadMemoryIndex();
  const next = {
    ...prev,
    ...partial,
    updatedAt: new Date().toISOString(),
  };
  writeJson(join(MEMORY_ROOT, "index.json"), next);
  return next;
}

export function writeGuildDump({ inventory, members }) {
  ensureTree();
  const guildDir = join(MEMORY_ROOT, "guild");

  writeJson(join(guildDir, "inventory.json"), inventory);
  writeJson(join(guildDir, "roles.json"), {
    scannedAt: inventory.scannedAt,
    roles: inventory.roles || [],
  });
  writeJson(join(guildDir, "channels.json"), {
    scannedAt: inventory.scannedAt,
    categories: inventory.categories || [],
    channels: inventory.channels || [],
  });
  writeJson(join(guildDir, "members.json"), {
    scannedAt: new Date().toISOString(),
    count: members.length,
    members,
  });

  return guildDir;
}

export function writeChatDump(channelMeta, messages, transcript) {
  ensureTree();
  const channelId = channelMeta.channelId || channelMeta.id;
  const channelName = channelMeta.channelName || channelMeta.name || "channel";
  const slug = String(channelName)
    .replace(/[^\w-]+/g, "-")
    .slice(0, 40);
  const folder = `${channelId || "unknown"}_${slug}`;
  const dir = join(MEMORY_ROOT, "chats", folder);
  mkdirSync(dir, { recursive: true });

  const meta = {
    dumpedAt: new Date().toISOString(),
    ...channelMeta,
    channelId,
    channelName,
    messageCount: messages.length,
    oldest: messages[0]?.iso || null,
    newest: messages[messages.length - 1]?.iso || null,
  };

  writeJson(join(dir, "messages.json"), messages);
  writeJson(join(dir, "meta.json"), meta);
  writeFileSync(join(dir, "transcript.txt"), `${transcript}\n`, "utf8");

  pruneOldChatFolders();
  return { dir, folder, meta };
}

function pruneOldChatFolders() {
  const chatsDir = join(MEMORY_ROOT, "chats");
  if (!existsSync(chatsDir)) return;

  const folders = readdirSync(chatsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => {
      const full = join(chatsDir, d.name);
      let mtime = 0;
      try {
        mtime = readFileSync(join(full, "meta.json"), "utf8") ? Date.now() : 0;
        const meta = readJson(join(full, "meta.json"), {});
        mtime = Date.parse(meta.dumpedAt || 0) || 0;
      } catch {
        mtime = 0;
      }
      return { name: d.name, full, mtime };
    })
    .sort((a, b) => b.mtime - a.mtime);

  for (const old of folders.slice(MAX_CHAT_FOLDERS)) {
    try {
      rmSync(old.full, { recursive: true, force: true });
    } catch {
      /* noop */
    }
  }
}

export function appendSnippets(snippets) {
  const index = loadMemoryIndex();
  const merged = [...(snippets || []), ...(index.recentSnippets || [])]
    .filter((s) => s?.text)
    .slice(0, MAX_INDEX_SNIPPETS);
  return saveMemoryIndex({ recentSnippets: merged });
}

export function writeHotTopics(topics) {
  ensureTree();
  const cleaned = (topics || []).slice(0, MAX_HOT_TOPICS);
  writeJson(join(MEMORY_ROOT, "topics", "hot.json"), {
    updatedAt: new Date().toISOString(),
    topics: cleaned,
  });
  return cleaned;
}

export function loadHotTopics() {
  return readJson(join(MEMORY_ROOT, "topics", "hot.json"), { topics: [] })?.topics || [];
}

export function loadGuildRoles() {
  return readJson(join(MEMORY_ROOT, "guild", "roles.json"), { roles: [] });
}

export function loadGuildChannels() {
  return readJson(join(MEMORY_ROOT, "guild", "channels.json"), {
    channels: [],
    categories: [],
  });
}

export function loadGuildMembers() {
  return readJson(join(MEMORY_ROOT, "guild", "members.json"), { members: [] });
}

/** Recent human lines across dumps — used for contextual replies. */
export function gatherRecentChatContext(limit = 12) {
  const index = loadMemoryIndex();
  const fromIndex = (index.recentSnippets || []).slice(0, limit);
  if (fromIndex.length >= Math.min(4, limit)) return fromIndex;

  const chatsDir = join(MEMORY_ROOT, "chats");
  if (!existsSync(chatsDir)) return fromIndex;

  const out = [...fromIndex];
  const folders = readdirSync(chatsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);

  for (const folder of folders) {
    if (out.length >= limit) break;
    const rows = readJson(join(chatsDir, folder, "messages.json"), []) || [];
    for (let i = rows.length - 1; i >= 0 && out.length < limit; i--) {
      const m = rows[i];
      if (m?.isBot || !m?.content?.trim()) continue;
      out.push({
        channelId: folder.split("_")[0],
        authorId: m.authorId,
        authorName: m.authorName,
        text: String(m.content).slice(0, 160),
        iso: m.iso,
      });
    }
  }

  return out.slice(0, limit);
}

/** Lookup helper for cognitive answers about IDs / names. */
export function findEntityByQuery(query) {
  const q = String(query || "").toLowerCase().trim();
  if (!q) return null;

  const idMatch = q.match(/\b(\d{17,20})\b/);
  const roles = loadGuildRoles().roles || [];
  const channels = loadGuildChannels().channels || [];
  const categories = loadGuildChannels().categories || [];
  const members = loadGuildMembers().members || [];

  if (idMatch) {
    const id = idMatch[1];
    const role = roles.find((r) => r.id === id);
    if (role) return { kind: "role", ...role };
    const ch = [...channels, ...categories].find((c) => c.id === id);
    if (ch) return { kind: "channel", ...ch };
    const mem = members.find((m) => m.id === id);
    if (mem) return { kind: "member", ...mem };
  }

  const role = roles.find((r) => r.name?.toLowerCase() === q || r.name?.toLowerCase().includes(q));
  if (role) return { kind: "role", ...role };

  const ch = [...channels, ...categories].find(
    (c) => c.name?.toLowerCase() === q || c.name?.toLowerCase().includes(q),
  );
  if (ch) return { kind: "channel", ...ch };

  const mem = members.find(
    (m) =>
      m.username?.toLowerCase() === q ||
      m.displayName?.toLowerCase() === q ||
      m.username?.toLowerCase().includes(q) ||
      m.displayName?.toLowerCase().includes(q),
  );
  if (mem) return { kind: "member", ...mem };

  return null;
}
