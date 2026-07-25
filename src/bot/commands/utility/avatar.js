import { SlashCommandBuilder } from "discord.js";
import { vortexEmbed } from "../../utils/brand.js";
import { withCommand } from "../../utils/commandKit.js";

export const data = new SlashCommandBuilder()
  .setName("avatar")
  .setDescription("View a Discord user's avatar")
  .addUserOption((option) =>
    option.setName("user").setDescription("User to show").setRequired(false),
  );

export const execute = withCommand("avatar", async (interaction) => {
  const user = interaction.options.getUser("user") || interaction.user;

  await interaction.editReply({
    embeds: [
      vortexEmbed({
        title: `${user.displayName}'s avatar`,
        image: { url: user.displayAvatarURL({ size: 512 }) },
      }),
    ],
  });
});
