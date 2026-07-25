import { SlashCommandBuilder } from "discord.js";
import {
  buildLeaderboardPayload,
  isCommunityHubInteraction,
  renderCommunityView,
} from "../../utils/communityHub.js";
import { replyApiError, withCommand } from "../../utils/commandKit.js";

export const data = new SlashCommandBuilder()
  .setName("community")
  .setDescription("Vortex07 community — leaderboard, activity & forum");

export const execute = withCommand("community", async (interaction) => {
  const ownerId = interaction.user.id;
  const state = { view: "leaderboard" };

  try {
    const initial = await buildLeaderboardPayload(ownerId);
    const message = await interaction.editReply({ ...initial, fetchReply: true });

    const collector = message.createMessageComponentCollector({ time: 300_000 });

    collector.on("collect", async (componentInteraction) => {
      if (!isCommunityHubInteraction(componentInteraction, ownerId)) return;

      if (componentInteraction.user.id !== ownerId) {
        await componentInteraction.reply({ content: "This community menu isn't yours." });
        return;
      }

      if (componentInteraction.isStringSelectMenu()) {
        state.view = componentInteraction.values[0] || "leaderboard";
      }

      try {
        const rendered = await renderCommunityView(state.view, ownerId);
        await componentInteraction.update(rendered.payload);
      } catch (error) {
        await replyApiError(componentInteraction, "Community feed unavailable", error);
      }
    });

    collector.on("end", async () => {
      await message.edit({ components: [] }).catch(() => {});
    });
  } catch (error) {
    await replyApiError(interaction, "Community unavailable", error);
  }
});
