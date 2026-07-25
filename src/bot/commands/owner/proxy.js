import { SlashCommandBuilder } from "discord.js";
import { replyEmbeds } from "../../utils/commandKit.js";
import {
  ownerEmbed,
  replyOwnerError,
  withOwnerCommand,
} from "../../utils/ownerKit.js";
import {
  grantProxy,
  revokeProxy,
  clearAllProxies,
  listProxyGrants,
} from "../../flavor/cognition/ownerProxy.js";

export const data = new SlashCommandBuilder()
  .setName("proxy")
  .setDescription("[Owner] Let a member control the bot temporarily")
  .setDMPermission(false)
  .addSubcommand((s) =>
    s
      .setName("grant")
      .setDescription("Grant proxy control")
      .addUserOption((o) => o.setName("user").setDescription("Member to obey").setRequired(true))
      .addIntegerOption((o) =>
        o
          .setName("messages")
          .setDescription("How many elevated actions (omit = until restart)")
          .setMinValue(1)
          .setMaxValue(500),
      ),
  )
  .addSubcommand((s) =>
    s
      .setName("revoke")
      .setDescription("Revoke proxy from a user")
      .addUserOption((o) => o.setName("user").setDescription("Member").setRequired(true)),
  )
  .addSubcommand((s) => s.setName("list").setDescription("List active proxies"))
  .addSubcommand((s) => s.setName("clear").setDescription("Clear all proxies"));

export const execute = withOwnerCommand("proxy", async (interaction) => {
  const sub = interaction.options.getSubcommand();

  if (sub === "grant") {
    const user = interaction.options.getUser("user", true);
    const messages = interaction.options.getInteger("messages");
    const duration =
      messages == null
        ? { remaining: null, label: "until restart" }
        : { remaining: messages, label: `${messages} message${messages === 1 ? "" : "s"}` };

    const member = await interaction.guild.members.fetch(user.id).catch(() => null);
    grantProxy(user.id, interaction.user.id, duration, member?.displayName || user.username);

    return replyEmbeds(interaction, [
      ownerEmbed({
        title: "Proxy granted",
        description: `<@${user.id}> can boss the bot for **${duration.label}**.\nThey can \`ping everyone\`, \`say …\`, digests, etc.`,
      }),
    ]);
  }

  if (sub === "revoke") {
    const user = interaction.options.getUser("user", true);
    const ok = revokeProxy(user.id);
    return replyEmbeds(interaction, [
      ownerEmbed({
        title: ok ? "Proxy revoked" : "Not proxied",
        description: ok ? `Revoked <@${user.id}>` : `<@${user.id}> had no grant`,
      }),
    ]);
  }

  if (sub === "clear") {
    clearAllProxies();
    return replyEmbeds(interaction, [
      ownerEmbed({ title: "Proxies cleared", description: "All proxy grants wiped." }),
    ]);
  }

  if (sub === "list") {
    const rows = listProxyGrants();
    const body = rows.length
      ? rows
          .map((r) => {
            const left = r.remaining === null ? "until restart" : `${r.remaining} left`;
            return `• <@${r.id}> — ${left}`;
          })
          .join("\n")
      : "Nobody on proxy.";
    return replyEmbeds(interaction, [
      ownerEmbed({ title: "Active proxies", description: body }),
    ]);
  }

  return replyOwnerError(interaction, "Unknown", "Unknown subcommand");
});
