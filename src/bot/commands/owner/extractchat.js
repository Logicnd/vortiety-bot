import { SlashCommandBuilder, ChannelType } from "discord.js";
import { replyOwnerError, replyOwnerSuccess, withOwnerCommand } from "../../utils/ownerKit.js";
import {
  extractChatToProject,
  getExtractOutputRoot,
  KNOWN_CHANNELS,
  MAX_AMOUNT,
} from "../../lib/chat-extract.js";

export const data = new SlashCommandBuilder()
  .setName("extractchat")
  .setDescription("[Owner] Pull recent Discord messages into vortex07/dev/chat-extracts/")
  .addIntegerOption((opt) =>
    opt
      .setName("amount")
      .setDescription(`How many recent messages to extract (1–${MAX_AMOUNT})`)
      .setRequired(true)
      .setMinValue(1)
      .setMaxValue(MAX_AMOUNT),
  )
  .addChannelOption((opt) =>
    opt
      .setName("channel")
      .setDescription("Channel to scrape (default: #chat)")
      .addChannelTypes(ChannelType.GuildText, ChannelType.PublicThread, ChannelType.PrivateThread),
  )
  .setDMPermission(false);

export const execute = withOwnerCommand("extractchat", async (interaction) => {
  if (!interaction.guild) {
    return replyOwnerError(interaction, "Guild only", "Run this in Vortiety.");
  }

  const amount = interaction.options.getInteger("amount", true);
  const channelOpt = interaction.options.getChannel("channel");
  const channel = channelOpt
    ? await interaction.guild.channels.fetch(channelOpt.id).catch(() => null)
    : await interaction.guild.channels.fetch(KNOWN_CHANNELS.chat).catch(() => null);

  if (!channel?.isTextBased?.()) {
    return replyOwnerError(interaction, "Bad channel", "Pick a text channel or leave empty for #chat.");
  }

  await interaction.editReply({
    content: `Extracting **${amount}** messages from <#${channel.id}>…`,
  });

  try {
    const result = await extractChatToProject(channel, amount, {
      requestedBy: interaction.user.tag,
    });

    const relDir = result.dir.replace(/\\/g, "/");
    const preview = result.meta.newest
      ? `Latest: \`${result.meta.newest.slice(11, 19)}\` · Oldest: \`${result.meta.oldest?.slice(11, 19) || "n/a"}\``
      : "No messages found.";

    await replyOwnerSuccess(interaction, "Chat extracted", [
      { name: "Messages", value: `${result.count} saved`, inline: true },
      { name: "Channel", value: `<#${channel.id}>`, inline: true },
      { name: "Span", value: preview, inline: false },
      {
        name: "Folder",
        value: `\`${relDir}\`\n\`messages.json\` · \`transcript.txt\` · \`meta.json\``,
        inline: false,
      },
      {
        name: "Paste to Cursor",
        value: `Open \`dev/chat-extracts/.../transcript.txt\` in the vortex07 repo and drop it in chat.`,
        inline: false,
      },
    ]);
  } catch (error) {
    await replyOwnerError(
      interaction,
      "Extract failed",
      `${error.message}\n\nOutput root: \`${getExtractOutputRoot()}\``,
    );
  }
});
