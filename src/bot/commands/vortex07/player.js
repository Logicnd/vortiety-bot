import { SlashCommandBuilder } from "discord.js";
import {
  resolvePlayerOrSelf,
  playerNotFoundEmbed,
} from "../../utils/playerResolve.js";
import {
  getActorUserId,
  isPlayerHubInteraction,
  renderPlayerView,
  resolvePlayerRaw,
  searchPlayerForHub,
} from "../../utils/playerHub.js";
import { replyEmbeds, replyApiError, withCommand } from "../../utils/commandKit.js";

export const data = new SlashCommandBuilder()
  .setName("player")
  .setDescription("Look up a playvortex player — rep, status, views & guestbook")
  .addStringOption((opt) =>
    opt
      .setName("username")
      .setDescription("Username or ID — omit for your linked account")
      .setRequired(false)
      .setMaxLength(32),
  );

export const execute = withCommand("player", async (interaction) => {
  const query = interaction.options.getString("username");
  const actorUserId = await getActorUserId(interaction);

  let resolved;
  if (!query || query.trim().toLowerCase() === "me") {
    const self = await resolvePlayerOrSelf(interaction, null);
    if (!self) {
      return replyEmbeds(interaction, [playerNotFoundEmbed(null)]);
    }
    resolved = {
      ok: true,
      player: self,
      rawUser: await resolvePlayerRaw(self),
    };
  } else {
    try {
      resolved = await searchPlayerForHub(query);
    } catch (error) {
      return replyApiError(interaction, "Player lookup failed", error);
    }
  }

  if (!resolved.ok) {
    return replyEmbeds(interaction, [resolved.error]);
  }

  const ownerId = interaction.user.id;
  const state = {
    view: "overview",
    player: resolved.player,
    rawUser: resolved.rawUser,
    actorUserId,
  };

  try {
    const rendered = await renderPlayerView(state, ownerId);
    const message = await interaction.editReply({ ...rendered.payload, fetchReply: true });

    const collector = message.createMessageComponentCollector({ time: 300_000 });

    collector.on("collect", async (componentInteraction) => {
      if (!isPlayerHubInteraction(componentInteraction, ownerId, state.player.id)) return;

      if (componentInteraction.user.id !== ownerId) {
        await componentInteraction.reply({ content: "This player menu isn't yours." });
        return;
      }

      if (componentInteraction.isStringSelectMenu()) {
        state.view = componentInteraction.values[0] || "overview";
      }

      try {
        const rendered = await renderPlayerView(state, ownerId);
        await componentInteraction.update(rendered.payload);
      } catch (error) {
        await replyApiError(componentInteraction, "View unavailable", error);
      }
    });

    collector.on("end", async () => {
      await message.edit({ components: [] }).catch(() => {});
    });
  } catch (error) {
    await replyApiError(interaction, "Player lookup failed", error);
  }
});
