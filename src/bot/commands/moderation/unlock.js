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
  .setName("unlock")
  .setDescription("Unlock this channel for @everyone")
  .addStringOption((option) =>
    option.setName("reason").setDescription("Reason for unlocking").setRequired(false),
  )
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels);

export const execute = withModCommand(
  "unlock",
  async (interaction) => {
    const reason = modReason(interaction);

    const ok = await runModAction(interaction, "Unlock", async () => {
      await lockChannel(interaction.channel, false);
    });
    if (!ok) return;

    await replyModSuccess(interaction, "Channel unlocked", [
      { name: "Channel", value: `<#${interaction.channelId}>`, inline: true },
      { name: "Moderator", value: `<@${interaction.user.id}>`, inline: true },
      { name: "Reason", value: reason },
    ]);
  },
  {
    permission: PermissionFlagsBits.ManageChannels,
    permissionLabel: "Manage Channels",
    actionLabel: "Unlock channel",
  },
);
