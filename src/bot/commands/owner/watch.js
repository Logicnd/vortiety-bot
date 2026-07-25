import { SlashCommandBuilder } from "discord.js";
import { replyEmbeds } from "../../utils/commandKit.js";
import { ownerEmbed, replyOwnerError, withOwnerCommand } from "../../utils/ownerKit.js";
import {
  addWatchTerm,
  removeWatchTerm,
  listWatchTerms,
} from "../../flavor/cognition/watchlist.js";

export const data = new SlashCommandBuilder()
  .setName("watch")
  .setDescription("[Owner] Keyword watchlist — DM you on hits")
  .setDMPermission(false)
  .addSubcommand((s) =>
    s
      .setName("add")
      .setDescription("Watch a keyword")
      .addStringOption((o) =>
        o.setName("term").setDescription("Word/phrase to watch").setRequired(true).setMinLength(3).setMaxLength(48),
      ),
  )
  .addSubcommand((s) =>
    s
      .setName("remove")
      .setDescription("Stop watching a keyword")
      .addStringOption((o) => o.setName("term").setDescription("Term").setRequired(true)),
  )
  .addSubcommand((s) => s.setName("list").setDescription("List watched terms"));

export const execute = withOwnerCommand("watch", async (interaction) => {
  const sub = interaction.options.getSubcommand();

  if (sub === "add") {
    const term = interaction.options.getString("term", true);
    const res = addWatchTerm(term, interaction.user.id);
    if (!res) return replyOwnerError(interaction, "Bad term", "Need 3+ characters.");
    return replyEmbeds(interaction, [
      ownerEmbed({
        title: res.exists ? "Already watching" : "Watch added",
        description: `Term: **${res.term}**\nI'll DM owners when it shows up in chat.`,
      }),
    ]);
  }

  if (sub === "remove") {
    const term = interaction.options.getString("term", true);
    const n = removeWatchTerm(term);
    return replyEmbeds(interaction, [
      ownerEmbed({
        title: n ? "Watch removed" : "Not found",
        description: n ? `Stopped watching **${term}**` : `Wasn't watching **${term}**`,
      }),
    ]);
  }

  const terms = listWatchTerms();
  return replyEmbeds(interaction, [
    ownerEmbed({
      title: "Watchlist",
      description: terms.length
        ? terms.map((t) => `• **${t.term}**`).join("\n")
        : "Empty — `/watch add term:scam`",
    }),
  ]);
});
