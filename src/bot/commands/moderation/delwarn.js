import { SlashCommandBuilder } from "discord.js";
import { countWarnings, removeWarning } from "../../../utils/warnStorage.js";
import {
  modActionFields,
  modReason,
  PermissionFlagsBits,
  replyModError,
  replyModSuccess,
  withModCommand,
} from "../../utils/moderationKit.js";

export const data = new SlashCommandBuilder()
  .setName("delwarn")
  .setDescription("Remove a specific warning case from a member")
  .addUserOption((option) =>
    option.setName("user").setDescription("Member who was warned").setRequired(true),
  )
  .addIntegerOption((option) =>
    option.setName("case").setDescription("Warning case ID from /warnings").setRequired(true).setMinValue(1),
  )
  .addStringOption((option) =>
    option.setName("reason").setDescription("Reason for removing the warning").setRequired(false),
  )
  .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers);

export const execute = withModCommand(
  "delwarn",
  async (interaction) => {
    const targetUser = interaction.options.getUser("user", true);
    const caseId = interaction.options.getInteger("case", true);
    const reason = modReason(interaction);

    const remaining = removeWarning(interaction.guildId, targetUser.id, caseId);
    if (remaining === null) {
      return replyModError(
        interaction,
        "Case not found",
        `No warning **#${caseId}** found for **${targetUser.tag}**.`,
      );
    }

    await replyModSuccess(interaction, "Warning removed", modActionFields({
      target: targetUser,
      moderatorId: interaction.user.id,
      reason,
      extra: [
        { name: "Removed case", value: `#${caseId}`, inline: true },
        { name: "Remaining", value: String(countWarnings(interaction.guildId, targetUser.id)), inline: true },
      ],
    }));
  },
  {
    permission: PermissionFlagsBits.ModerateMembers,
    permissionLabel: "Moderate Members",
    actionLabel: "Delete warning",
  },
);
