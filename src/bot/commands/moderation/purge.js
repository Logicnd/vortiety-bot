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
  .setName("purge")
  .setDescription("Delete recent messages from a specific member")
  .addUserOption((option) =>
    option.setName("user").setDescription("Member whose messages to delete").setRequired(true),
  )
  .addIntegerOption((option) =>
    option
      .setName("amount")
      .setDescription("Messages to scan (1–100)")
      .setRequired(true)
      .setMinValue(1)
      .setMaxValue(100),
  )
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages);

export const execute = withModCommand(
  "purge",
  async (interaction) => {
    const targetUser = interaction.options.getUser("user", true);
    const amount = interaction.options.getInteger("amount", true);

    await deferMod(interaction);

    let deletedSize = 0;
    const ok = await runModAction(interaction, "Purge", async () => {
      const messages = await interaction.channel.messages.fetch({ limit: 100 });
      const targetMessages = [...messages
        .filter((message) => message.author.id === targetUser.id)
        .values()].slice(0, amount);

      if (!targetMessages.length) return;

      const deleted = await interaction.channel.bulkDelete(targetMessages, true);
      deletedSize = deleted.size;
    });
    if (!ok) return;

    if (!deletedSize) {
      return replyModError(
        interaction,
        "Nothing deleted",
        `No recent messages from **${targetUser.tag}** were found (or they're older than 14 days).`,
      );
    }

    await replyModSuccess(interaction, "Messages purged", modActionFields({
      target: targetUser,
      moderatorId: interaction.user.id,
      reason: `Purged ${deletedSize} message(s)`,
      extra: [
        { name: "Deleted", value: String(deletedSize), inline: true },
        { name: "Channel", value: `<#${interaction.channelId}>`, inline: true },
      ],
    }));
  },
  {
    permission: PermissionFlagsBits.ManageMessages,
    permissionLabel: "Manage Messages",
    actionLabel: "Purge messages",
  },
);
