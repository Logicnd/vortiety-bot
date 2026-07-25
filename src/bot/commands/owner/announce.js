import { SlashCommandBuilder } from "discord.js";
import { postExtensionUpdate } from "../../utils/discordPoster.js";
import {
  ownerEmbed,
  replyOwnerError,
  replyOwnerSuccess,
  withOwnerCommand,
} from "../../utils/ownerKit.js";

export const data = new SlashCommandBuilder()
  .setName("announce")
  .setDescription("[Owner] Post a Vortex07 extension update to the updates channel")
  .addStringOption((option) =>
    option.setName("version").setDescription("Version string, e.g. 1.2.0").setRequired(true),
  )
  .addStringOption((option) =>
    option
      .setName("changelog")
      .setDescription("Changelog — separate items with |")
      .setRequired(true),
  );

export const execute = withOwnerCommand("announce", async (interaction) => {
  const version = interaction.options.getString("version", true).trim();
  const changelog = interaction.options.getString("changelog", true).trim();

  try {
    await postExtensionUpdate(version, changelog);
    await replyOwnerSuccess(interaction, "Extension update posted", [
      { name: "Version", value: version, inline: true },
      { name: "Channel", value: "Updates channel", inline: true },
      { name: "Changelog", value: changelog.slice(0, 1024) },
    ]);
  } catch (error) {
    await replyOwnerError(
      interaction,
      "Post failed",
      error.message || "Could not post the extension update.",
    );
  }
});
