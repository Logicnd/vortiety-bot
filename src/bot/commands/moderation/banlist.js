import { SlashCommandBuilder } from "discord.js";
import { modEmbed } from "../../utils/brand.js";
import { replyEmbeds } from "../../utils/commandKit.js";
import {
  PermissionFlagsBits,
  replyModError,
  withModCommand,
} from "../../utils/moderationKit.js";

export const data = new SlashCommandBuilder()
  .setName("banlist")
  .setDescription("Show recent bans in this server")
  .addIntegerOption((option) =>
    option
      .setName("limit")
      .setDescription("How many bans to show (max 20)")
      .setMinValue(1)
      .setMaxValue(20),
  )
  .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers);

export const execute = withModCommand(
  "banlist",
  async (interaction) => {
    const limit = interaction.options.getInteger("limit") ?? 10;

    const bans = await interaction.guild.bans.fetch().catch(() => null);
    if (!bans) {
      return replyModError(interaction, "Ban list unavailable", "Could not fetch the ban list.");
    }

    if (!bans.size) {
      return replyModError(interaction, "No bans", "Nobody is banned from this server.");
    }

    const lines = [...bans.values()]
      .slice(0, limit)
      .map((ban) => {
        const reason = ban.reason ? ban.reason.slice(0, 80) : "No reason";
        return `**\`${ban.user.id}\`** · ${ban.user.tag}\n${reason}`;
      });

    await replyEmbeds(interaction, [
      modEmbed({
        title: "Ban list",
        description: lines.join("\n\n").slice(0, 4000),
        fields: [
          { name: "Shown", value: String(Math.min(limit, bans.size)), inline: true },
          { name: "Total bans", value: String(bans.size), inline: true },
          { name: "Unban", value: "Use `/unban userid:<id>`" },
        ],
      }),
    ]);
  },
  {
    permission: PermissionFlagsBits.BanMembers,
    permissionLabel: "Ban Members",
    actionLabel: "View ban list",
  },
);
