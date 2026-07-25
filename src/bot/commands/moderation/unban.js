import { SlashCommandBuilder } from "discord.js";
import {
  modActionFields,
  modReason,
  parseUserIdInput,
  PermissionFlagsBits,
  replyModError,
  replyModSuccess,
  runModAction,
  withModCommand,
} from "../../utils/moderationKit.js";

export const data = new SlashCommandBuilder()
  .setName("unban")
  .setDescription("Remove a ban for a user ID")
  .addStringOption((option) =>
    option
      .setName("userid")
      .setDescription("Banned user's ID")
      .setRequired(true),
  )
  .addStringOption((option) =>
    option.setName("reason").setDescription("Reason for the unban").setRequired(false),
  )
  .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers);

export const execute = withModCommand(
  "unban",
  async (interaction) => {
    const userId = parseUserIdInput(interaction.options.getString("userid", true));
    const reason = modReason(interaction);

    if (!userId) {
      return replyModError(interaction, "Invalid user ID", "Provide a valid numeric user ID.");
    }

    const ban = await interaction.guild.bans.fetch(userId).catch(() => null);
    if (!ban) {
      return replyModError(interaction, "Not banned", "That user is not banned from this server.");
    }

    const ok = await runModAction(interaction, "Unban", async () => {
      await interaction.guild.bans.remove(userId, reason);
    });
    if (!ok) return;

    await replyModSuccess(interaction, "User unbanned", modActionFields({
      target: ban.user,
      moderatorId: interaction.user.id,
      reason,
    }));
  },
  {
    permission: PermissionFlagsBits.BanMembers,
    permissionLabel: "Ban Members",
    actionLabel: "Unban",
  },
);
