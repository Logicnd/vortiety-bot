import { SlashCommandBuilder } from "discord.js";
import {
  assertMemberAction,
  assertNotProtected,
  assertNotSelf,
  MAX_TIMEOUT_MS,
  modActionFields,
  modReason,
  parseDuration,
  PermissionFlagsBits,
  replyModError,
  replyModSuccess,
  requireGuildMember,
  runModAction,
  withModCommand,
} from "../../utils/moderationKit.js";

export const data = new SlashCommandBuilder()
  .setName("timeout")
  .setDescription("Timeout a member for a duration")
  .addUserOption((option) =>
    option.setName("user").setDescription("Member to timeout").setRequired(true),
  )
  .addStringOption((option) =>
    option.setName("duration").setDescription("Duration: 10m, 1h, 2d").setRequired(true),
  )
  .addStringOption((option) =>
    option.setName("reason").setDescription("Reason for the timeout").setRequired(false),
  )
  .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers);

export const execute = withModCommand(
  "timeout",
  async (interaction) => {
    const targetUser = interaction.options.getUser("user", true);
    const durationStr = interaction.options.getString("duration", true);
    const reason = modReason(interaction);
    const durationMs = parseDuration(durationStr);

    if (!durationMs) {
      return replyModError(interaction, "Invalid duration", "Use format like `10m`, `1h`, or `2d`.");
    }
    if (durationMs > MAX_TIMEOUT_MS) {
      return replyModError(interaction, "Duration too long", "Maximum timeout is 28 days.");
    }

    if (!(await assertNotSelf(interaction, targetUser, "timeout"))) return;
    if (!(await assertNotProtected(interaction, targetUser))) return;

    const targetMember = await requireGuildMember(interaction, targetUser);
    if (!targetMember) return;
    if (!(await assertMemberAction(interaction, targetMember, "timeout", "moderatable"))) return;

    const ok = await runModAction(interaction, "Timeout", async () => {
      await targetMember.timeout(durationMs, reason);
    });
    if (!ok) return;

    await replyModSuccess(interaction, "User timed out", modActionFields({
      target: targetUser,
      moderatorId: interaction.user.id,
      reason,
      extra: [{ name: "Duration", value: durationStr, inline: true }],
    }));
  },
  {
    permission: PermissionFlagsBits.ModerateMembers,
    permissionLabel: "Timeout Members",
    actionLabel: "Timeout",
  },
);
