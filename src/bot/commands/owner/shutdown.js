import { SlashCommandBuilder } from "discord.js";
import {
  ownerErrorEmbed,
  withOwnerCommand,
} from "../../utils/ownerKit.js";
import { replyEmbeds } from "../../utils/commandKit.js";

export const data = new SlashCommandBuilder()
  .setName("shutdown")
  .setDescription("[Owner] Gracefully shut down the bot & API")
  .addBooleanOption((option) =>
    option
      .setName("confirm")
      .setDescription("Must be true to shut down")
      .setRequired(true),
  );

export const execute = withOwnerCommand("shutdown", async (interaction) => {
  const confirm = interaction.options.getBoolean("confirm", true);

  if (!confirm) {
    return replyEmbeds(interaction, [
      ownerErrorEmbed("Not confirmed", "Set `confirm:true` to shut down the bot."),
    ]);
  }

  await replyEmbeds(interaction, [
    ownerErrorEmbed(
      "Shutting down",
      "Vortality bot + API will stop in a few seconds. Restart with `npm run dev`.",
    ),
  ]);

  setTimeout(() => {
    process.exit(0);
  }, 2_000);
});
