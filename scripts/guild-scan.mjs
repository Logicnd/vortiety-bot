#!/usr/bin/env node
/**
 * Full guild inventory — categories, channels, roles with IDs.
 *   node scripts/guild-scan.mjs
 *   node scripts/guild-scan.mjs --guild GUILD_ID
 */
import dotenv from "dotenv";
import { writeFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { ChannelType, Client, GatewayIntentBits } from "discord.js";

dotenv.config();

const __dirname = dirname(fileURLToPath(import.meta.url));
const token = process.env.DISCORD_TOKEN || process.env.BOT_TOKEN || "";
const guildIdArg = process.argv.find((a) => a.startsWith("--guild="))?.split("=")[1];
const guildId = guildIdArg || process.env.GUILD_ID || process.env.DISCORD_GUILD_ID || "";

const FROZEN_CATEGORY_ID = "1517286604052365392";

if (!token) {
  console.error("Missing DISCORD_TOKEN in .env");
  process.exit(1);
}

const TYPE_LABEL = {
  [ChannelType.GuildCategory]: "category",
  [ChannelType.GuildText]: "text",
  [ChannelType.GuildVoice]: "voice",
  [ChannelType.GuildForum]: "forum",
  [ChannelType.GuildAnnouncement]: "announcement",
  [ChannelType.GuildStageVoice]: "stage",
};

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

client.once("ready", async () => {
  const guild =
    (guildId ? client.guilds.cache.get(guildId) : null) ||
    client.guilds.cache.first();

  if (!guild) {
    console.error("Guild not found. Set GUILD_ID or pass --guild=ID");
    process.exit(1);
  }

  await guild.roles.fetch();
  await guild.channels.fetch();

  const categories = [];
  const channels = [];
  const frozen = { categoryId: FROZEN_CATEGORY_ID, channelIds: [] };

  for (const ch of guild.channels.cache.values()) {
    const row = {
      id: ch.id,
      name: ch.name,
      type: TYPE_LABEL[ch.type] || String(ch.type),
      parentId: ch.parentId || null,
      position: ch.position,
      topic: "topic" in ch ? ch.topic || null : null,
    };

    if (ch.type === ChannelType.GuildCategory) {
      categories.push(row);
    } else {
      channels.push(row);
      if (ch.parentId === FROZEN_CATEGORY_ID || ch.id === FROZEN_CATEGORY_ID) {
        frozen.channelIds.push(ch.id);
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

  const inventory = {
    scannedAt: new Date().toISOString(),
    guild: {
      id: guild.id,
      name: guild.name,
      ownerId: guild.ownerId,
      premiumTier: guild.premiumTier,
      premiumSubscriptionCount: guild.premiumSubscriptionCount,
    },
    frozen,
    categories,
    channels,
    roles,
  };

  const outPath = join(__dirname, "..", "data", "guild-inventory.json");
  writeFileSync(outPath, `${JSON.stringify(inventory, null, 2)}\n`, "utf8");

  console.log(`Guild: ${guild.name} (${guild.id})`);
  console.log(`Categories: ${categories.length} · Channels: ${channels.length} · Roles: ${roles.length}`);
  console.log(`VORTEX frozen category: ${FROZEN_CATEGORY_ID}`);
  console.log(`VORTEX child channels: ${frozen.channelIds.length}`);
  console.log(`Written: ${outPath}`);

  console.log("\n── CATEGORIES ──");
  for (const c of categories) {
    const lock = c.id === FROZEN_CATEGORY_ID ? " [FROZEN]" : "";
    console.log(`${c.id}  ${c.name}${lock}`);
  }

  console.log("\n── CHANNELS ──");
  for (const c of channels) {
    const lock = frozen.channelIds.includes(c.id) ? " [FROZEN]" : "";
    console.log(`${c.id}  ${c.name}  (${c.type})  parent=${c.parentId || "—"}${lock}`);
  }

  console.log("\n── ROLES ──");
  for (const r of roles) {
    console.log(`${r.id}  ${r.name}  ${r.color}  hoist=${r.hoist}  managed=${r.managed}`);
  }

  client.destroy();
});

client.login(token).catch((err) => {
  console.error("Login failed:", err.message);
  process.exit(1);
});
