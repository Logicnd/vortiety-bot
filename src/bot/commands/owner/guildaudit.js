import { SlashCommandBuilder, ChannelType } from "discord.js";
import {
  formatUptime,
  ownerEmbed,
  replyOwnerError,
  withOwnerCommand,
} from "../../utils/ownerKit.js";
import { replyEmbeds } from "../../utils/commandKit.js";
import { client } from "../../client.js";

export const data = new SlashCommandBuilder()
  .setName("guildaudit")
  .setDescription("[Owner] Deep audit of this server's stats & bot state")
  .setDMPermission(false);

export const execute = withOwnerCommand("guildaudit", async (interaction) => {
  if (!interaction.guild) {
    return replyOwnerError(interaction, "Guild only", "Run this in a server.");
  }

  const guild = interaction.guild;
  const [members, bans] = await Promise.all([
    guild.members.fetch().catch(() => null),
    guild.bans.fetch().catch(() => null),
  ]);

  const channels = guild.channels.cache;
  const textChannels = channels.filter((ch) => ch.type === ChannelType.GuildText).size;
  const voiceChannels = channels.filter((ch) => ch.type === ChannelType.GuildVoice).size;
  const threads = channels.filter((ch) => ch.isThread?.()).size;

  const botMember = guild.members.me;
  const topRole = botMember?.roles.highest?.name || "—";

  await replyEmbeds(interaction, [
    ownerEmbed({
      title: `Guild audit — ${guild.name}`,
      thumbnail: guild.iconURL({ size: 256 }) ? { url: guild.iconURL({ size: 256 }) } : undefined,
      fields: [
        { name: "Guild ID", value: guild.id, inline: true },
        { name: "Owner", value: `<@${guild.ownerId}>`, inline: true },
        { name: "Members", value: String(members?.size ?? guild.memberCount), inline: true },
        { name: "Roles", value: String(guild.roles.cache.size), inline: true },
        { name: "Text channels", value: String(textChannels), inline: true },
        { name: "Voice channels", value: String(voiceChannels), inline: true },
        { name: "Threads", value: String(threads), inline: true },
        { name: "Bans", value: String(bans?.size ?? "—"), inline: true },
        { name: "Bot role", value: topRole, inline: true },
        { name: "Bot uptime", value: formatUptime(process.uptime()), inline: true },
        { name: "Gateway ping", value: `${Math.round(client.ws.ping)}ms`, inline: true },
        {
          name: "Boost",
          value: `Tier ${guild.premiumTier} · ${guild.premiumSubscriptionCount || 0} boosts`,
          inline: true,
        },
        {
          name: "Created",
          value: `<t:${Math.floor(guild.createdTimestamp / 1000)}:R>`,
          inline: true,
        },
      ],
    }),
  ]);
});
