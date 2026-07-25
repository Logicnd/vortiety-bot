import { SlashCommandBuilder } from "discord.js";
import { replyEmbeds } from "../../utils/commandKit.js";
import {
  ownerEmbed,
  replyOwnerError,
  withOwnerCommand,
} from "../../utils/ownerKit.js";
import { forceGuildMindRefresh, getGuildMindStatus } from "../../flavor/cognition/guildMind.js";
import { getMemoryRoot, loadMemoryIndex, loadHotTopics } from "../../flavor/cognition/memoryBank.js";

/** Alias for /guildmind — easier to find when memory feels stale. */
export const data = new SlashCommandBuilder()
  .setName("mindrefresh")
  .setDescription("[Owner] Force-refresh guild mind memory (same as /guildmind force)")
  .setDMPermission(false)
  .addIntegerOption((o) =>
    o
      .setName("messages")
      .setDescription("Messages per channel (default 120)")
      .setMinValue(20)
      .setMaxValue(300),
  );

export const execute = withOwnerCommand("mindrefresh", async (interaction) => {
  if (!interaction.guild) {
    return replyOwnerError(interaction, "Guild only", "Run this in Vortiety.");
  }

  const messagesPerChannel = interaction.options.getInteger("messages") || 120;
  const result = await forceGuildMindRefresh(interaction.client, { messagesPerChannel });

  if (!result.ok) {
    return replyEmbeds(interaction, [
      ownerEmbed({
        title: "Mind refresh failed",
        description: [
          `Reason: \`${result.reason || "unknown"}\``,
          result.error ? `Detail: ${String(result.error).slice(0, 200)}` : null,
        ]
          .filter(Boolean)
          .join("\n"),
      }),
    ]);
  }

  const index = result.index || loadMemoryIndex();
  const topics = loadHotTopics()
    .slice(0, 6)
    .map((t) => `**${t.word}**`)
    .join(", ");
  const status = getGuildMindStatus();

  await replyEmbeds(interaction, [
    ownerEmbed({
      title: "Mind refreshed",
      description: [
        `**${index.guildName || interaction.guild.name}** · \`${result.dumps}\` dumps · \`${index.memberCount}\` members`,
        topics ? `hot: ${topics}` : "hot: warming",
        `live: ${status.liveBuffer} · \`${getMemoryRoot()}\``,
      ].join("\n"),
    }),
  ]);
});
