import { SlashCommandBuilder } from "discord.js";
import { vortexEmbed, errorEmbed } from "../../utils/brand.js";
import { replyEmbeds, withCommand } from "../../utils/commandKit.js";

export const data = new SlashCommandBuilder()
  .setName("serverinfo")
  .setDescription("Information about this Discord server");

export const execute = withCommand("serverinfo", async (interaction) => {
  const guild = interaction.guild;

  if (!guild) {
    return replyEmbeds(interaction, [errorEmbed("Guild only", "Use this in a server.")]);
  }

  await interaction.editReply({
    embeds: [
      vortexEmbed({
        title: guild.name,
        thumbnail: guild.iconURL({ size: 256 }) ? { url: guild.iconURL({ size: 256 }) } : undefined,
        fields: [
          { name: "ID", value: guild.id, inline: true },
          { name: "Owner", value: `<@${guild.ownerId}>`, inline: true },
          { name: "Members", value: String(guild.memberCount), inline: true },
          { name: "Channels", value: String(guild.channels.cache.size), inline: true },
          { name: "Roles", value: String(guild.roles.cache.size), inline: true },
          {
            name: "Created",
            value: `<t:${Math.floor(guild.createdTimestamp / 1000)}:R>`,
            inline: true,
          },
          { name: "Boost tier", value: String(guild.premiumTier), inline: true },
        ],
      }),
    ],
  });
});
