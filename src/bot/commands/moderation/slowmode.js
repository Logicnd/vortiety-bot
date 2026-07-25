import { SlashCommandBuilder } from "discord.js";
import {
  PermissionFlagsBits,
  replyModSuccess,
  runModAction,
  withModCommand,
} from "../../utils/moderationKit.js";

export const data = new SlashCommandBuilder()
  .setName("slowmode")
  .setDescription("Set slowmode for this channel")
  .addIntegerOption((option) =>
    option
      .setName("seconds")
      .setDescription("Delay between messages (0 to disable, max 21600)")
      .setRequired(true)
      .setMinValue(0)
      .setMaxValue(21_600),
  )
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels);

export const execute = withModCommand(
  "slowmode",
  async (interaction) => {
    const seconds = interaction.options.getInteger("seconds", true);

    const ok = await runModAction(interaction, "Slowmode", async () => {
      await interaction.channel.setRateLimitPerUser(seconds, `Set by ${interaction.user.tag}`);
    });
    if (!ok) return;

    await replyModSuccess(interaction, seconds ? "Slowmode enabled" : "Slowmode disabled", [
      { name: "Channel", value: `<#${interaction.channelId}>`, inline: true },
      { name: "Delay", value: seconds ? `${seconds}s` : "Off", inline: true },
      { name: "Moderator", value: `<@${interaction.user.id}>`, inline: true },
    ]);
  },
  {
    permission: PermissionFlagsBits.ManageChannels,
    permissionLabel: "Manage Channels",
    actionLabel: "Set slowmode",
  },
);
