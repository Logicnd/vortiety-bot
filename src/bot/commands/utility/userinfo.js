import { SlashCommandBuilder } from "discord.js";
import { vortexEmbed, errorEmbed } from "../../utils/brand.js";
import { replyEmbeds, withCommand } from "../../utils/commandKit.js";

export const data = new SlashCommandBuilder()
  .setName("userinfo")
  .setDescription("Discord account info for a user")
  .addUserOption((option) =>
    option.setName("user").setDescription("User to inspect").setRequired(false),
  );

export const execute = withCommand("userinfo", async (interaction) => {
  const user = interaction.options.getUser("user") || interaction.user;

  if (!interaction.guild) {
    return replyEmbeds(interaction, [
      errorEmbed("Guild only", "Use this command in a server."),
    ], {});
  }

  const member = await interaction.guild.members.fetch(user.id).catch(() => null);

  await interaction.editReply({
    embeds: [
      vortexEmbed({
        title: user.displayName,
        thumbnail: { url: user.displayAvatarURL({ size: 256 }) },
        fields: [
          { name: "ID", value: user.id, inline: true },
          { name: "Username", value: user.username, inline: true },
          {
            name: "Joined server",
            value: member?.joinedAt ? `<t:${Math.floor(member.joinedAt.getTime() / 1000)}:R>` : "—",
            inline: true,
          },
          {
            name: "Account created",
            value: `<t:${Math.floor(user.createdTimestamp / 1000)}:R>`,
            inline: true,
          },
          {
            name: "Roles",
            value:
              member && member.roles.cache.size > 1
                ? member.roles.cache
                    .filter((role) => role.id !== interaction.guild.id)
                    .map((role) => role.name)
                    .slice(0, 12)
                    .join(", ") || "None"
                : "None",
          },
        ],
      }),
    ],
  });
});
