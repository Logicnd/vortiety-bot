import { SlashCommandBuilder, ChannelType } from "discord.js";
import { vortexEmbed } from "../../utils/brand.js";
import {
  replyOwnerError,
  replyOwnerSuccess,
  withOwnerCommand,
} from "../../utils/ownerKit.js";

export const data = new SlashCommandBuilder()
  .setName("broadcast")
  .setDescription("[Owner] Send an official embed announcement to a channel")
  .addChannelOption((option) =>
    option
      .setName("channel")
      .setDescription("Target channel")
      .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
      .setRequired(true),
  )
  .addStringOption((option) =>
    option.setName("title").setDescription("Embed title").setRequired(true),
  )
  .addStringOption((option) =>
    option.setName("message").setDescription("Embed body").setRequired(true),
  );

export const execute = withOwnerCommand("broadcast", async (interaction) => {
  const channel = interaction.options.getChannel("channel", true);
  const title = interaction.options.getString("title", true);
  const message = interaction.options.getString("message", true);

  if (!channel.isTextBased()) {
    return replyOwnerError(interaction, "Invalid channel", "Pick a text channel.");
  }

  const sent = await channel.send({
    embeds: [
      vortexEmbed({
        title,
        description: message,
        footer: { text: `Announced by ${interaction.user.username}` },
      }),
    ],
  });

  await replyOwnerSuccess(interaction, "Broadcast sent", [
    { name: "Channel", value: `<#${channel.id}>`, inline: true },
    { name: "Message", value: `[Jump to post](${sent.url})`, inline: true },
  ]);
});
