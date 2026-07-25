import { SlashCommandBuilder } from "discord.js";
import {
  deferMod,
  modActionFields,
  PermissionFlagsBits,
  replyModError,
  replyModSuccess,
  runModAction,
  withModCommand,
} from "../../utils/moderationKit.js";

export const data = new SlashCommandBuilder()
  .setName("clear")
  .setDescription("Delete recent messages in this channel")
  .addIntegerOption((option) =>
    option
      .setName("amount")
      .setDescription("Messages to delete (1–100)")
      .setRequired(true)
      .setMinValue(1)
      .setMaxValue(100),
  )
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages);

export const execute = withModCommand(
  "clear",
  async (interaction) => {
    const amount = interaction.options.getInteger("amount", true);

    await deferMod(interaction);

    let deletedSize = 0;
    const ok = await runModAction(interaction, "Clear", async () => {
      const messages = await interaction.channel.messages.fetch({ limit: amount });
      const deleted = await interaction.channel.bulkDelete(messages, true);
      deletedSize = deleted.size;
    });
    if (!ok) return;

    if (!deletedSize) {
      return replyModError(
        interaction,
        "Nothing deleted",
        "No messages could be deleted. They may be older than 14 days.",
      );
    }

    await replyModSuccess(interaction, "Messages cleared", [
      { name: "Deleted", value: String(deletedSize), inline: true },
      { name: "Channel", value: `<#${interaction.channelId}>`, inline: true },
      { name: "Moderator", value: `<@${interaction.user.id}>`, inline: true },
    ]);
  },
  {
    permission: PermissionFlagsBits.ManageMessages,
    permissionLabel: "Manage Messages",
    actionLabel: "Clear messages",
  },
);
