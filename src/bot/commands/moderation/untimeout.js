import { SlashCommandBuilder } from "discord.js";
import {
  assertMemberAction,
  modActionFields,
  modReason,
  PermissionFlagsBits,
  replyModError,
  replyModSuccess,
  requireGuildMember,
  runModAction,
  withModCommand,
} from "../../utils/moderationKit.js";

export const data = new SlashCommandBuilder()
  .setName("untimeout")
  .setDescription("Remove a member's timeout")
  .addUserOption((option) =>
    option.setName("user").setDescription("Member to untimeout").setRequired(true),
  )
  .addStringOption((option) =>
    option.setName("reason").setDescription("Reason for removing the timeout").setRequired(false),
  )
  .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers);

export const execute = withModCommand(
  "untimeout",
  async (interaction) => {
    const targetUser = interaction.options.getUser("user", true);
    const reason = modReason(interaction);

    const targetMember = await requireGuildMember(interaction, targetUser);
    if (!targetMember) return;

    if (!targetMember.communicationDisabledUntilTimestamp) {
      return replyModError(interaction, "Not timed out", "That member doesn't have an active timeout.");
    }

    if (!(await assertMemberAction(interaction, targetMember, "untimeout", "moderatable"))) return;

    const ok = await runModAction(interaction, "Untimeout", async () => {
      await targetMember.timeout(null, reason);
    });
    if (!ok) return;

    await replyModSuccess(interaction, "Timeout removed", modActionFields({
      target: targetUser,
      moderatorId: interaction.user.id,
      reason,
    }));
  },
  {
    permission: PermissionFlagsBits.ModerateMembers,
    permissionLabel: "Timeout Members",
    actionLabel: "Untimeout",
  },
);
