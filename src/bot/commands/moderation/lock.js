import { SlashCommandBuilder } from "discord.js";
import {
  lockChannel,
  modReason,
  PermissionFlagsBits,
  replyModSuccess,
  runModAction,
  withModCommand,
} from "../../utils/moderationKit.js";

export const data = new SlashCommandBuilder()
  .setName("lock")
  .setDescription("Lock this channel for @everyone")
  .addStringOption((option) =>
    option.setName("reason").setDescription("Reason for locking").setRequired(false),
  )
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels);

export const execute = withModCommand(
  "lock",
  async (interaction) => {
    const reason = modReason(interaction);

    const ok = await runModAction(interaction, "Lock", async () => {
      await lockChannel(interaction.channel, true);
    });
    if (!ok) return;

    await replyModSuccess(interaction, "Channel locked", [
      { name: "Channel", value: `<#${interaction.channelId}>`, inline: true },
      { name: "Moderator", value: `<@${interaction.user.id}>`, inline: true },
      { name: "Reason", value: reason },
    ]);
  },
  {
    permission: PermissionFlagsBits.ManageChannels,
    permissionLabel: "Manage Channels",
    actionLabel: "Lock channel",
  },
);
