import { ActionRowBuilder, StringSelectMenuBuilder } from "discord.js";
import { fetchGame, fetchGames } from "./vortexApi.js";
import { fetchV07GameVotes } from "./vortex07Api.js";
import {
  formatGameName,
  getGamePlayUrl,
  getGameThumbnailUrl,
} from "../../utils/vortexAssets.js";
import { gameEmbed, errorEmbed } from "./brand.js";

export const GAME_VIEWS = [
  { label: "Overview", value: "overview", description: "Game info & ratings" },
  { label: "Vortex07 ratings", value: "ratings", description: "Likes, dislikes & score" },
  { label: "Comments", value: "comments", description: "Coming soon" },
];

export function parseGameVotes(votes = {}) {
  const likes = Number(votes.likes ?? votes.up ?? votes.upvotes ?? 0);
  const dislikes = Number(votes.dislikes ?? votes.down ?? votes.downvotes ?? 0);
  const total = likes + dislikes;
  const ratio =
    votes.ratioPercent != null
      ? Number(votes.ratioPercent)
      : total > 0
        ? Math.round((likes / total) * 100)
        : null;

  return { likes, dislikes, total, ratio, myVote: votes.myVote ?? null };
}

export function formatRatingSummary(votes) {
  const { likes, dislikes, total, ratio } = parseGameVotes(votes);
  if (total === 0) return "No Vortex07 ratings yet";
  return `👍 **${likes}** · 👎 **${dislikes}** · **${ratio}%** positive`;
}

export function gameMenuCustomId(ownerId, gameId) {
  return `game:${ownerId}:${gameId}:menu`;
}

export function isGameHubInteraction(interaction, ownerId, gameId) {
  return (interaction.customId || "") === gameMenuCustomId(ownerId, gameId);
}

export function buildGameSelectRow(ownerId, gameId, selected = "overview") {
  return new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId(gameMenuCustomId(ownerId, gameId))
      .setPlaceholder("Switch view…")
      .addOptions(
        GAME_VIEWS.map((view) => ({
          label: view.label,
          value: view.value,
          description: view.description,
          default: view.value === selected,
        })),
      ),
  );
}

export async function fetchGameBundle(gameId) {
  const [game, votes] = await Promise.all([
    fetchGame(gameId).catch(() => null),
    fetchV07GameVotes(gameId).catch(() => null),
  ]);

  if (!game) {
    return { ok: false, error: errorEmbed("Game not found", `No game with ID **${gameId}** on playvortex.io.`) };
  }

  return { ok: true, game, votes: votes || {} };
}

export async function buildBrowsePayload(games) {
  const preview = games.slice(0, 10);
  const description = preview
    .map(
      (game) =>
        `**#${game.id} ${formatGameName(game.name)}** — ${game.creator_name}\n[Play](${getGamePlayUrl(game.id)})`,
    )
    .join("\n\n");

  const firstGame = preview[0];

  return {
    embeds: [
      gameEmbed({
        title: "playvortex.io games",
        description: description || "_No games returned._",
        fields: [
          { name: "Total", value: String(games.length), inline: true },
          { name: "Details", value: "Use `/game id:<number>` for ratings (comments coming soon)", inline: true },
        ],
        thumbnail: firstGame
          ? { url: getGameThumbnailUrl(firstGame.id, firstGame.thumbnail_version) }
          : undefined,
      }),
    ],
    components: [],
  };
}

export async function buildGameOverviewPayload(game, votes, ownerId, gameId) {
  const playUrl = getGamePlayUrl(game.id);
  const ratingLine = formatRatingSummary(votes);

  return {
    embeds: [
      gameEmbed({
        title: formatGameName(game.name),
        description: game.description || "_No description._",
        url: playUrl,
        image: { url: getGameThumbnailUrl(game.id, game.thumbnail_version) },
        fields: [
          { name: "Game ID", value: String(game.id), inline: true },
          { name: "Creator", value: game.creator_name || "—", inline: true },
          { name: "Vortex07 rating", value: ratingLine, inline: false },
          { name: "Play", value: `[Open on playvortex.io](${playUrl})` },
        ],
      }),
    ],
    components: [buildGameSelectRow(ownerId, gameId, "overview")],
  };
}

export async function buildGameRatingsPayload(game, votes, ownerId, gameId) {
  const { likes, dislikes, total, ratio, myVote } = parseGameVotes(votes);
  const playUrl = getGamePlayUrl(game.id);
  const ratioText = total > 0 ? `${ratio}% positive` : "No votes yet";

  const fields = [
    { name: "👍 Likes", value: String(likes), inline: true },
    { name: "👎 Dislikes", value: String(dislikes), inline: true },
    { name: "Score", value: ratioText, inline: true },
  ];

  if (total > 0) {
    const barLen = 20;
    const likeBars = Math.round((likes / total) * barLen);
    const bar = "█".repeat(likeBars) + "░".repeat(barLen - likeBars);
    fields.push({ name: "Rating bar", value: `\`${bar}\`` });
  }

  fields.push({
    name: "Rate in-game",
    value: "Use Vortex07 on the game page at playvortex.io to like or dislike.",
  });

  return {
    embeds: [
      gameEmbed({
        title: `${formatGameName(game.name)} — Vortex07 ratings`,
        url: playUrl,
        description: `[Play game](${playUrl})`,
        fields,
        thumbnail: { url: getGameThumbnailUrl(game.id, game.thumbnail_version) },
      }),
    ],
    components: [buildGameSelectRow(ownerId, gameId, "ratings")],
  };
}

export async function buildGameCommentsPayload(game, ownerId, gameId) {
  const playUrl = getGamePlayUrl(game.id);

  return {
    ok: true,
    payload: {
      embeds: [
        gameEmbed({
          title: `${formatGameName(game.name)} — comments`,
          url: playUrl,
          description: "**COMING SOON**\n\nGame comments are on the way — we're still wiring up the backend.",
          fields: [{ name: "Play", value: `[Open on playvortex.io](${playUrl})` }],
        }),
      ],
      components: [buildGameSelectRow(ownerId, gameId, "comments")],
    },
  };
}

export async function renderGameView(state, ownerId) {
  const { game, gameId, view } = state;

  switch (view) {
    case "ratings": {
      const votes = await fetchV07GameVotes(gameId).catch(() => state.votes || {});
      state.votes = votes;
      return {
        ok: true,
        payload: await buildGameRatingsPayload(game, votes, ownerId, gameId),
      };
    }
    case "comments": {
      const result = await buildGameCommentsPayload(game, ownerId, gameId);
      if (!result.ok) return result;
      return { ok: true, payload: result.payload };
    }
    case "overview":
    default: {
      const votes = state.votes || {};
      return {
        ok: true,
        payload: await buildGameOverviewPayload(game, votes, ownerId, gameId),
      };
    }
  }
}

export async function loadGamesBrowse() {
  const games = await fetchGames();
  return buildBrowsePayload(games);
}
