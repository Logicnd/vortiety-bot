import { SlashCommandBuilder } from "discord.js";
import {
  fetchGameBundle,
  isGameHubInteraction,
  loadGamesBrowse,
  renderGameView,
  buildGameOverviewPayload,
} from "../../utils/gameHub.js";
import { replyEmbeds, replyApiError, withCommand } from "../../utils/commandKit.js";
import { fetchGames } from "../../utils/vortexApi.js";
import { formatGameName } from "../../../utils/vortexAssets.js";

export const data = new SlashCommandBuilder()
  .setName("game")
  .setDescription("Browse or inspect a playvortex.io game (Vortex07 ratings)")
  .addIntegerOption((opt) =>
    opt
      .setName("id")
      .setDescription("Game ID — omit to browse the catalog")
      .setRequired(false)
      .setAutocomplete(true),
  );

export async function autocomplete(interaction) {
  const focusedValue = interaction.options.getFocused();

  try {
    const games = await fetchGames();
    const query = focusedValue.toLowerCase();
    const filtered = games
      .filter(
        (game) =>
          String(game.id).startsWith(query) || game.name.toLowerCase().includes(query),
      )
      .slice(0, 25);

    await interaction.respond(
      filtered.map((game) => ({
        name: `#${game.id} ${formatGameName(game.name)}`.slice(0, 100),
        value: game.id,
      })),
    );
  } catch {
    await interaction.respond([]);
  }
}

export const execute = withCommand("game", async (interaction) => {
  const id = interaction.options.getInteger("id");

  if (!id) {
    try {
      const payload = await loadGamesBrowse();
      return interaction.editReply(payload);
    } catch (error) {
      return replyApiError(interaction, "Games unavailable", error);
    }
  }

  try {
    const bundle = await fetchGameBundle(id);
    if (!bundle.ok) {
      return replyEmbeds(interaction, [bundle.error]);
    }

    const ownerId = interaction.user.id;
    const state = {
      view: "overview",
      gameId: id,
      game: bundle.game,
      votes: bundle.votes,
    };

    const initial = await buildGameOverviewPayload(bundle.game, bundle.votes, ownerId, id);
    const message = await interaction.editReply({ ...initial, fetchReply: true });

    const collector = message.createMessageComponentCollector({ time: 300_000 });

    collector.on("collect", async (componentInteraction) => {
      if (!isGameHubInteraction(componentInteraction, ownerId, id)) return;

      if (componentInteraction.user.id !== ownerId) {
        await componentInteraction.reply({ content: "This game menu isn't yours." });
        return;
      }

      if (componentInteraction.isStringSelectMenu()) {
        state.view = componentInteraction.values[0] || "overview";
      }

      const rendered = await renderGameView(state, ownerId);
      if (!rendered.ok) {
        await componentInteraction.update({
          embeds: [rendered.error],
          components: [],
        });
        return;
      }

      await componentInteraction.update(rendered.payload);
    });

    collector.on("end", async () => {
      await message.edit({ components: [] }).catch(() => {});
    });
  } catch (error) {
    await replyApiError(interaction, "Game lookup failed", error, {
      userId: interaction.user.id,
      gameId: id,
    });
  }
});
