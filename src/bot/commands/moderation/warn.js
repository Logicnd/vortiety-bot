import { SlashCommandBuilder } from "discord.js";
import { addWarning, countWarnings } from "../../../utils/warnStorage.js";
import {
  assertNotProtected,
  assertNotSelf,
  modActionFields,
  modReason,
  PermissionFlagsBits,
  replyModSuccess,
  withModCommand,
} from "../../utils/moderationKit.js";

export const data = new SlashCommandBuilder()
  .setName("warn")
  .setDescription("Issue a warning to a member")
  .addUserOption((option) =>
    option.setName("user").setDescription("Member to warn").setRequired(true),
  )
  .addStringOption((option) =>
    option.setName("reason").setDescription("Reason for the warning").setRequired(true),
  )
  .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers);

export const execute = withModCommand(
  "warn",
  async (interaction) => {
    const targetUser = interaction.options.getUser("user", true);
    const reason = modReason(interaction);

    if (!(await assertNotSelf(interaction, targetUser, "warn"))) return;
    if (!(await assertNotProtected(interaction, targetUser))) return;

    const entry = addWarning(interaction.guildId, targetUser.id, {
      reason,
      moderatorId: interaction.user.id,
    });
    const total = countWarnings(interaction.guildId, targetUser.id);

    await replyModSuccess(interaction, "Warning issued", modActionFields({
      target: targetUser,
      moderatorId: interaction.user.id,
      reason,
      extra: [
        { name: "Case ID", value: `#${entry.id}`, inline: true },
        { name: "Total warnings", value: String(total), inline: true },
      ],
    }));
  },
  {
    permission: PermissionFlagsBits.ModerateMembers,
    permissionLabel: "Moderate Members",
    actionLabel: "Warn",
  },
);
