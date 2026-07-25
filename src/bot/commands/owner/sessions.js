import { SlashCommandBuilder } from "discord.js";
import { getAllLinkedAccounts } from "../../../utils/sessionStorage.js";
import {
  ownerEmbed,
  withOwnerCommand,
} from "../../utils/ownerKit.js";
import { replyEmbeds } from "../../utils/commandKit.js";

export const data = new SlashCommandBuilder()
  .setName("sessions")
  .setDescription("[Owner] Inspect all linked playvortex accounts & session health");

export const execute = withOwnerCommand("sessions", async (interaction) => {
  const accounts = getAllLinkedAccounts();
  const live = accounts.filter((row) => row.hasSession).length;

  if (!accounts.length) {
    return replyEmbeds(interaction, [
      ownerEmbed({
        title: "Linked accounts",
        description: "_No linked accounts in storage._",
      }),
    ]);
  }

  const lines = accounts.slice(0, 15).map((row) => {
    const session = row.hasSession ? "🟢 live" : "🔴 expired";
    const name = row.username || "—";
    return `\`${row.userId}\` · **${name}** · ${session} · vortex \`${row.vortexUserId ?? "?"}\``;
  });

  await replyEmbeds(interaction, [
    ownerEmbed({
      title: "Linked accounts",
      description: lines.join("\n"),
      fields: [
        { name: "Total linked", value: String(accounts.length), inline: true },
        { name: "Live sessions", value: String(live), inline: true },
        { name: "Expired", value: String(accounts.length - live), inline: true },
        {
          name: "Inspect one",
          value: "Use `/linklookup` with a Discord user.",
        },
      ],
    }),
  ]);
});
