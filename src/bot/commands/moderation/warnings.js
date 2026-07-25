import { SlashCommandBuilder } from "discord.js";
import { clearWarnings, getWarnings } from "../../../utils/warnStorage.js";
import { modEmbed } from "../../utils/brand.js";
import { replyEmbeds } from "../../utils/commandKit.js";
import {
  PermissionFlagsBits,
  replyModError,
  replyModSuccess,
  withModCommand,
} from "../../utils/moderationKit.js";

export const data = new SlashCommandBuilder()
  .setName("warnings")
  .setDescription("View or clear warnings for a member")
  .addUserOption((option) =>
    option.setName("user").setDescription("Member to inspect").setRequired(true),
  )
  .addBooleanOption((option) =>
    option
      .setName("clear")
      .setDescription("Clear all warnings for this member")
      .setRequired(false),
  )
  .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers);

function formatWarning(row) {
  const ts = row.at ? `<t:${Math.floor(new Date(row.at).getTime() / 1000)}:R>` : "unknown";
  return `**#${row.id}** · ${ts} · <@${row.moderatorId}>\n${row.reason}`;
}

export const execute = withModCommand(
  "warnings",
  async (interaction) => {
    const targetUser = interaction.options.getUser("user", true);
    const shouldClear = interaction.options.getBoolean("clear") ?? false;

    if (shouldClear) {
      const removed = clearWarnings(interaction.guildId, targetUser.id);
      if (!removed) {
        return replyModError(interaction, "No warnings", "That member has no warnings to clear.");
      }

      return replyModSuccess(interaction, "Warnings cleared", [
        { name: "User", value: `${targetUser.tag} (\`${targetUser.id}\`)`, inline: true },
        { name: "Removed", value: String(removed), inline: true },
        { name: "Moderator", value: `<@${interaction.user.id}>`, inline: true },
      ]);
    }

    const warnings = getWarnings(interaction.guildId, targetUser.id);
    if (!warnings.length) {
      return replyModError(interaction, "No warnings", `**${targetUser.tag}** has a clean record.`);
    }

    const body = warnings.slice(0, 10).map(formatWarning).join("\n\n");

    await replyEmbeds(interaction, [
      modEmbed({
        title: `Warnings — ${targetUser.username}`,
        description: body.slice(0, 4000),
        fields: [
          { name: "Total", value: String(warnings.length), inline: true },
          { name: "User ID", value: targetUser.id, inline: true },
          {
            name: "Remove one",
            value: "Use `/delwarn` with the case ID.",
          },
        ],
      }),
    ]);
  },
  {
    permission: PermissionFlagsBits.ModerateMembers,
    permissionLabel: "Moderate Members",
    actionLabel: "View warnings",
  },
);
