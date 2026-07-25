import { SlashCommandBuilder } from "discord.js";
import {
  assertMemberAction,
  assertNotProtected,
  assertNotSelf,
  modActionFields,
  modReason,
  PermissionFlagsBits,
  replyModSuccess,
  requireGuildMember,
  runModAction,
  withModCommand,
} from "../../utils/moderationKit.js";

export const data = new SlashCommandBuilder()
  .setName("kick")
  .setDescription("Kick a member from the server")
  .addUserOption((option) =>
    option.setName("user").setDescription("Member to kick").setRequired(true),
  )
  .addStringOption((option) =>
    option.setName("reason").setDescription("Reason for the kick").setRequired(false),
  )
  .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers);

export const execute = withModCommand(
  "kick",
  async (interaction) => {
    const targetUser = interaction.options.getUser("user", true);
    const reason = modReason(interaction);

    if (!(await assertNotSelf(interaction, targetUser, "kick"))) return;
    if (!(await assertNotProtected(interaction, targetUser))) return;

    const targetMember = await requireGuildMember(interaction, targetUser);
    if (!targetMember) return;
    if (!(await assertMemberAction(interaction, targetMember, "kick", "kickable"))) return;

    const ok = await runModAction(interaction, "Kick", async () => {
      await targetMember.kick(reason);
    });
    if (!ok) return;

    await replyModSuccess(interaction, "User kicked", modActionFields({
      target: targetUser,
      moderatorId: interaction.user.id,
      reason,
    }));
  },
  {
    permission: PermissionFlagsBits.KickMembers,
    permissionLabel: "Kick Members",
    actionLabel: "Kick",
  },
);
