import { SlashCommandBuilder } from "discord.js";
import { replyOwnerSuccess, replyOwnerError, withOwnerCommand } from "../../utils/ownerKit.js";
import {
  getSpeechQuirkStats,
  clearSpeechRules,
  purgeInvasiveSpeechRules,
  setSpeechQuirksEnabled,
} from "../../flavor/speechQuirks/state.js";

export const data = new SlashCommandBuilder()
  .setName("speechquirks")
  .setDescription("[Owner] View or reset chat speech-transform rules")
  .addSubcommand((sub) => sub.setName("list").setDescription("Active rules loaded from disk"))
  .addSubcommand((sub) =>
    sub.setName("clear").setDescription("Reset to default rules only (fixes garbled chat)"),
  )
  .addSubcommand((sub) =>
    sub
      .setName("purge")
      .setDescription("Remove PU / letter-prefix rules only (keeps albuquerque + letter inserts)"),
  )
  .addSubcommand((sub) =>
    sub
      .setName("toggle")
      .setDescription("Enable/disable applying speech rules to bot replies")
      .addBooleanOption((opt) =>
        opt.setName("enabled").setDescription("On or off").setRequired(true),
      ),
  )
  .setDMPermission(false);

export const execute = withOwnerCommand("speechquirks", async (interaction) => {
  const sub = interaction.options.getSubcommand();

  if (sub === "list") {
    const stats = getSpeechQuirkStats();
    const lines = (stats.rules || []).map((r) => `• ${r.type}${r.suffix ? ` **${r.suffix}**` : ""}${r.phrase ? ` "${r.phrase}"` : ""}${r.letter ? ` letter ${r.letter}` : ""}`);
    return replyOwnerSuccess(interaction, "Speech quirks", [
      { name: "Enabled", value: stats.enabled ? "yes" : "no", inline: true },
      { name: "Count", value: String(stats.count), inline: true },
      {
        name: "Rules",
        value: lines.length ? lines.slice(0, 12).join("\n").slice(0, 1020) : "none",
      },
    ]);
  }

  if (sub === "clear") {
    const rules = clearSpeechRules();
    return replyOwnerSuccess(interaction, "Speech quirks cleared", [
      { name: "Reset to", value: `${rules.length} default rule(s)`, inline: true },
      { name: "Tip", value: "Restart not required — takes effect immediately.", inline: false },
    ]);
  }

  if (sub === "purge") {
    const rules = purgeInvasiveSpeechRules();
    return replyOwnerSuccess(interaction, "Invasive quirks purged", [
      { name: "Remaining", value: `${rules.length} rule(s) — PU / KIO prefix removed`, inline: false },
      { name: "Tip", value: "Bot replies no longer get PU on every word.", inline: false },
    ]);
  }

  if (sub === "toggle") {
    const enabled = interaction.options.getBoolean("enabled", true);
    setSpeechQuirksEnabled(enabled);
    return replyOwnerSuccess(interaction, `Speech quirks ${enabled ? "on" : "off"}`, [
      { name: "Status", value: enabled ? "rules apply to bot text" : "rules saved but not applied", inline: false },
    ]);
  }

  return replyOwnerError(interaction, "Unknown subcommand", "Use list, clear, or toggle.");
});
