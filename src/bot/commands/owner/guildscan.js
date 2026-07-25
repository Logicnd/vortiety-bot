import { SlashCommandBuilder } from "discord.js";
import { replyEmbeds } from "../../utils/commandKit.js";
import {
  ownerEmbed,
  replyOwnerError,
  withOwnerCommand,
} from "../../utils/ownerKit.js";
import {
  FROZEN_CATEGORY_ID,
  saveInventoryFile,
  scanGuildInventory,
} from "../../lib/guild-snapshot.js";

export const data = new SlashCommandBuilder()
  .setName("guildscan")
  .setDescription("[Owner] Full ID scan — categories, channels, roles (writes guild-inventory.json)")
  .setDMPermission(false);

export const execute = withOwnerCommand("guildscan", async (interaction) => {
  if (!interaction.guild) {
    return replyOwnerError(interaction, "Guild only", "Run this in Vortiety.");
  }

  await interaction.guild.roles.fetch();
  await interaction.guild.channels.fetch();

  const inventory = scanGuildInventory(interaction.guild);
  saveInventoryFile(inventory);

  const frozenLines = inventory.frozen.channelIds
    .map((id) => {
      const ch = interaction.guild.channels.cache.get(id);
      return ch ? `\`${id}\` ${ch.name}` : `\`${id}\``;
    })
    .join("\n");

  const catLines = inventory.categories
    .map((c) => {
      const lock = c.id === FROZEN_CATEGORY_ID ? " **[FROZEN]**" : "";
      return `\`${c.id}\` ${c.name}${lock}`;
    })
    .join("\n");

  const roleLines = inventory.roles
    .map((r) => `\`${r.id}\` **${r.name}** ${r.color}`)
    .join("\n");

  await replyEmbeds(interaction, [
    ownerEmbed({
      title: `Guild scan — ${inventory.guild.name}`,
      description: [
        `**${inventory.categories.length}** categories · **${inventory.channels.length}** channels · **${inventory.roles.length}** roles`,
        `Saved → \`data/guild-inventory.json\``,
      ].join("\n"),
      fields: [
        { name: "Categories", value: catLines.slice(0, 1020) || "—" },
        { name: "VORTEX (frozen)", value: frozenLines || "—" },
        { name: "Roles", value: roleLines.slice(0, 1020) || "—" },
      ],
    }),
  ]);
});
