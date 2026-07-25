import { SlashCommandBuilder, ChannelType } from "discord.js";
import { replyEmbeds } from "../../utils/commandKit.js";
import { ownerEmbed, withOwnerCommand } from "../../utils/ownerKit.js";
import { buildChannelDigest } from "../../flavor/cognition/digest.js";

export const data = new SlashCommandBuilder()
  .setName("digest")
  .setDescription("[Owner] AI + dump digest of a channel")
  .setDMPermission(false)
  .addChannelOption((o) =>
    o
      .setName("channel")
      .setDescription("Channel to digest (default: current)")
      .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement),
  );

export const execute = withOwnerCommand("digest", async (interaction) => {
  const channel = interaction.options.getChannel("channel") || interaction.channel;
  const dig = await buildChannelDigest(channel.id, { ai: true });

  await replyEmbeds(interaction, [
    ownerEmbed({
      title: `Digest · #${channel.name}`,
      description: dig.text,
    }),
  ]);
});
