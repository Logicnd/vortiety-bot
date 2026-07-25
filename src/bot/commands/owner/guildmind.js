import { SlashCommandBuilder } from "discord.js";
import { replyEmbeds } from "../../utils/commandKit.js";
import {
  ownerEmbed,
  replyOwnerError,
  withOwnerCommand,
} from "../../utils/ownerKit.js";
import {
  runGuildMindScan,
  getGuildMindStatus,
  forceGuildMindRefresh,
} from "../../flavor/cognition/guildMind.js";
import { getMemoryRoot, loadMemoryIndex, loadHotTopics } from "../../flavor/cognition/memoryBank.js";

export const data = new SlashCommandBuilder()
  .setName("guildmind")
  .setDescription("[Owner] Refresh guild + chat memory dump (data/temp/memory)")
  .setDMPermission(false)
  .addIntegerOption((o) =>
    o
      .setName("messages")
      .setDescription("Messages per channel to scrape (default 120)")
      .setMinValue(20)
      .setMaxValue(300),
  )
  .addBooleanOption((o) =>
    o
      .setName("force")
      .setDescription("Bypass cooldown / stuck lock (default true)"),
  );

export const execute = withOwnerCommand("guildmind", async (interaction) => {
  if (!interaction.guild) {
    return replyOwnerError(interaction, "Guild only", "Run this in Vortiety.");
  }

  const messagesPerChannel = interaction.options.getInteger("messages") || 120;
  const force = interaction.options.getBoolean("force");
  const useForce = force !== false;

  const result = useForce
    ? await forceGuildMindRefresh(interaction.client, { messagesPerChannel })
    : await runGuildMindScan(interaction.client, {
        force: true,
        messagesPerChannel,
      });

  if (!result.ok) {
    return replyEmbeds(interaction, [
      ownerEmbed({
        title: "Guild mind scan failed",
        description: [
          `Reason: \`${result.reason || "unknown"}\``,
          result.error ? `Detail: ${String(result.error).slice(0, 200)}` : null,
          "Try again with `force: True`, or `/mindrefresh`.",
        ]
          .filter(Boolean)
          .join("\n"),
      }),
    ]);
  }

  const index = result.index || loadMemoryIndex();
  const topics = loadHotTopics()
    .slice(0, 8)
    .map((t) => `**${t.word}** (${t.count})`)
    .join(", ");
  const status = getGuildMindStatus();

  await replyEmbeds(interaction, [
    ownerEmbed({
      title: "Guild mind refreshed",
      description: [
        `**${index.guildName || interaction.guild.name}**`,
        `\`${index.channelCount}\` channels · \`${index.roleCount}\` roles · \`${index.memberCount}\` members`,
        `\`${result.dumps}\` chat dumps · \`${index.scanMs ?? "?"}ms\``,
        `root → \`${getMemoryRoot()}\``,
        topics ? `hot: ${topics}` : "hot: warming up",
        `live buffer: ${status.liveBuffer}`,
      ].join("\n"),
    }),
  ]);
});
