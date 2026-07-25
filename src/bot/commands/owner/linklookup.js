import { SlashCommandBuilder } from "discord.js";
import {
  getLinkedAccount,
  getUserSession,
} from "../../../utils/sessionStorage.js";
import { fetchWithSession } from "../../utils/vortexApi.js";
import {
  ownerEmbed,
  replyOwnerError,
  withOwnerCommand,
} from "../../utils/ownerKit.js";
import { replyEmbeds } from "../../utils/commandKit.js";

export const data = new SlashCommandBuilder()
  .setName("linklookup")
  .setDescription("[Owner] Deep inspect a Discord user's link & session state")
  .addUserOption((option) =>
    option.setName("user").setDescription("Discord user to inspect").setRequired(true),
  );

export const execute = withOwnerCommand("linklookup", async (interaction) => {
  const target = interaction.options.getUser("user", true);
  const linked = getLinkedAccount(target.id);
  const session = getUserSession(target.id);

  if (!linked?.username) {
    return replyOwnerError(interaction, "Not linked", "That Discord user has no linked playvortex account.");
  }

  const fields = [
    { name: "Discord", value: `${target.tag} (\`${target.id}\`)`, inline: false },
    {
      name: "playvortex",
      value: `**${linked.username}** · ID \`${linked.vortexUserId ?? "—"}\``,
      inline: false,
    },
    {
      name: "Bot session",
      value: session?.session ? "Live cookie stored" : "Expired / missing cookie",
      inline: true,
    },
    {
      name: "Refresh token",
      value: linked.hasRefreshToken ? "Yes" : "No",
      inline: true,
    },
    {
      name: "Linked since",
      value: linked.createdAt
        ? `<t:${Math.floor(new Date(linked.createdAt).getTime() / 1000)}:R>`
        : "—",
      inline: true,
    },
    {
      name: "Last used",
      value: linked.lastUsed
        ? `<t:${Math.floor(new Date(linked.lastUsed).getTime() / 1000)}:R>`
        : "—",
      inline: true,
    },
  ];

  if (session?.session) {
    const probe = await fetchWithSession(target.id, "/api/external/me").catch(() => null);
    fields.push({
      name: "Live API probe",
      value: probe?.ok ? "✅ `/me` OK" : `❌ ${probe?.data?.error || "Failed"}`,
    });
  }

  await replyEmbeds(interaction, [
    ownerEmbed({
      title: "Link inspection",
      fields,
    }),
  ]);
});
