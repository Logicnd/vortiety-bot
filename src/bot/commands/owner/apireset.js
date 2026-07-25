import { SlashCommandBuilder } from "discord.js";
import { callLocalApi, replyOwnerError, replyOwnerSuccess, withOwnerCommand } from "../../utils/ownerKit.js";

export const data = new SlashCommandBuilder()
  .setName("apireset")
  .setDescription("[Owner] Reset local API monitoring counters")
  .addBooleanOption((option) =>
    option.setName("confirm").setDescription("Must be true").setRequired(true),
  );

export const execute = withOwnerCommand("apireset", async (interaction) => {
  const confirm = interaction.options.getBoolean("confirm", true);
  if (!confirm) {
    return replyOwnerError(interaction, "Not confirmed", "Set `confirm:true` to reset API stats.");
  }

  const result = await callLocalApi("/api/monitoring/reset", { method: "POST", auth: true });

  if (result.status !== 200) {
    return replyOwnerError(interaction, "Reset failed", `HTTP ${result.status}`);
  }

  await replyOwnerSuccess(interaction, "API monitoring reset", [
    { name: "Status", value: "Counters cleared", inline: true },
  ]);
});
