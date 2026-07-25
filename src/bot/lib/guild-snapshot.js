import { readFileSync, writeFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { ChannelType } from "discord.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const INVENTORY_PATH = join(__dirname, "..", "..", "data", "guild-inventory.json");

/** 🟪 VORTEX — never rename, move, perm, pin, archive, or delete. */
export const FROZEN_CATEGORY_ID = "1517286604052365392";

export const GUILD_ID = "1517274041910694038";

/**
 * Live frozen check: category itself + every channel/thread whose parent chain
 * includes the VORTEX category.
 * @param {import('discord.js').Guild} guild
 * @param {string} channelOrCategoryId
 */
export function buildFrozenSet(guild) {
  const frozen = new Set([FROZEN_CATEGORY_ID]);

  for (const ch of guild.channels.cache.values()) {
    if (ch.parentId === FROZEN_CATEGORY_ID) {
      frozen.add(ch.id);
    }
  }

  return frozen;
}

export function isFrozenId(frozenSet, id) {
  return frozenSet.has(id);
}

/**
 * @param {import('discord.js').Guild} guild
 */
export function scanGuildInventory(guild) {
  const frozenChannelIds = [];

  const categories = [];
  const channels = [];

  for (const ch of guild.channels.cache.values()) {
    const base = {
      id: ch.id,
      name: ch.name,
      type: channelTypeLabel(ch.type),
      parentId: ch.parentId || null,
      position: ch.position,
      topic: "topic" in ch ? ch.topic || null : null,
    };

    if (ch.type === ChannelType.GuildCategory) {
      categories.push(base);
    } else if (!ch.isThread?.()) {
      channels.push(base);
      if (ch.parentId === FROZEN_CATEGORY_ID) {
        frozenChannelIds.push(ch.id);
      }
    }
  }

  categories.sort((a, b) => a.position - b.position);
  channels.sort((a, b) => a.position - b.position);

  const roles = [...guild.roles.cache.values()]
    .filter((r) => r.id !== guild.id)
    .sort((a, b) => b.position - a.position)
    .map((r) => ({
      id: r.id,
      name: r.name,
      color: `#${r.color.toString(16).padStart(6, "0")}`,
      colorInt: r.color,
      hoist: r.hoist,
      mentionable: r.mentionable,
      managed: r.managed,
      position: r.position,
    }));

  return {
    scannedAt: new Date().toISOString(),
    guild: {
      id: guild.id,
      name: guild.name,
      ownerId: guild.ownerId,
      premiumTier: guild.premiumTier,
      premiumSubscriptionCount: guild.premiumSubscriptionCount,
    },
    frozen: {
      categoryId: FROZEN_CATEGORY_ID,
      channelIds: frozenChannelIds,
    },
    categories,
    channels,
    roles,
  };
}

function channelTypeLabel(type) {
  const map = {
    [ChannelType.GuildCategory]: "category",
    [ChannelType.GuildText]: "text",
    [ChannelType.GuildVoice]: "voice",
    [ChannelType.GuildForum]: "forum",
    [ChannelType.GuildAnnouncement]: "announcement",
    [ChannelType.GuildStageVoice]: "stage",
    [ChannelType.PublicThread]: "thread",
    [ChannelType.PrivateThread]: "thread",
    [ChannelType.AnnouncementThread]: "thread",
  };
  return map[type] || String(type);
}

export function loadInventoryFile() {
  try {
    return JSON.parse(readFileSync(INVENTORY_PATH, "utf8"));
  } catch {
    return null;
  }
}

export function saveInventoryFile(inventory) {
  writeFileSync(INVENTORY_PATH, `${JSON.stringify(inventory, null, 2)}\n`, "utf8");
}

/** Known IDs from last scan — used for pin targets & env hints. */
export const KNOWN_CHANNELS = {
  chat: "1517274042451890339",
  "start-here": "1517288356701012038",
  commands: "1517289668868309052",
  suggestions: "1517288150257369199",
  rules: "1517292341772288192",
  showcase: "1524879806611591309",
  "mod-log": "1520446721656623285",
  "bot-debug": "1524883436001689640",
  updates: "1519313239056453713",
  "announcements-start": "1520184858511540364",
  help: "1524879851264413809",
  leaks: "1519321579912298646",
  economy: "1524883404670369842",
  /** FROZEN — do not touch */
  "devlog-vortex": "1518173775068139650",
  "progress-vortex": "1518536526969962506",
  "announcements-vortex": "1517286649506304170",
};

export const KNOWN_CATEGORIES = {
  start: "1517288298534404096",
  community: "1517274042451890337",
  vortex07: "1519313157456269442",
  vortality: "1524883360344969447",
  vortex: FROZEN_CATEGORY_ID,
  staff: "1524883365424271495",
};

export const KNOWN_ROLES = {
  bot: "1517313029165944862",
  owner: "1517312470459486319",
  admin: "1517310030326534154",
  moderator: "1517293272026841258",
  dev: "1523069449685434439",
  member: "1517312898743931002",
  linked: "1524877416592314460",
  vortality: "1517284908370890976",
};
