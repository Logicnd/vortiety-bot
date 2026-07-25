import { SlashCommandBuilder } from "discord.js";
import {
  assertMemberAction,
  assertNotProtected,
  assertNotSelf,
  fetchTargetMember,
  modActionFields,
  modReason,
  PermissionFlagsBits,
  replyModSuccess,
  requireGuildMember,
  runModAction,
  withModCommand,
} from "../../utils/moderationKit.js";

export const data = new SlashCommandBuilder()
  .setName("ban")
  .setDescription("Ban a member from the server")
  .addUserOption((option) =>
    option.setName("user").setDescription("Member to ban").setRequired(true),
  )
  .addStringOption((option) =>
    option.setName("reason").setDescription("Reason for the ban").setRequired(false),
  )
  .addIntegerOption((option) =>
    option
      .setName("delete_days")
      .setDescription("Delete message history (0–7 days)")
      .setMinValue(0)
      .setMaxValue(7),
  )
  .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers);

export const execute = withModCommand(
  "ban",
  async (interaction) => {
    const targetUser = interaction.options.getUser("user", true);
    const reason = modReason(interaction);
    const deleteDays = interaction.options.getInteger("delete_days") ?? 0;

    if (!(await assertNotSelf(interaction, targetUser, "ban"))) return;
    if (!(await assertNotProtected(interaction, targetUser))) return;

    const targetMember = await fetchTargetMember(interaction, targetUser);
    if (targetMember && !(await assertMemberAction(interaction, targetMember, "ban", "bannable"))) {
      return;
    }

    const ok = await runModAction(interaction, "Ban", async () => {
      await interaction.guild.bans.create(targetUser.id, {
        reason,
        deleteMessageSeconds: deleteDays * 86_400,
      });
    });
    if (!ok) return;

    await replyModSuccess(interaction, "User banned", modActionFields({
      target: targetUser,
      moderatorId: interaction.user.id,
      reason,
      extra: deleteDays
        ? [{ name: "Message purge", value: `${deleteDays} day(s)`, inline: true }]
        : [],
    }));
  },
  {
    permission: PermissionFlagsBits.BanMembers,
    permissionLabel: "Ban Members",
    actionLabel: "Ban",
  },
);
