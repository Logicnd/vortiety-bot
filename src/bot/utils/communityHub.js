import { ActionRowBuilder, StringSelectMenuBuilder } from "discord.js";
import {
  fetchV07Activity,
  fetchV07ForumThreads,
} from "./vortex07Api.js";
import {
  fetchVortex07Leaderboard,
  fetchVortexUsernamesByIds,
} from "./vortexApi.js";
import { vortexEmbed, errorEmbed, LINKS } from "./brand.js";
import config from "../../config.js";

export const COMMUNITY_VIEWS = [
  { label: "Leaderboard", value: "leaderboard", description: "Top rep players" },
  { label: "Activity", value: "activity", description: "Recent rep events" },
  { label: "Forum — General", value: "forum-general", description: "General threads" },
  { label: "Forum — Dev", value: "forum-dev", description: "Development threads" },
  { label: "Forum — Leaks", value: "forum-leaks", description: "Leaks threads" },
];

const FORUM_LABELS = {
  general: "General",
  dev: "Development",
  leaks: "Leaks",
};

export function communityMenuCustomId(ownerId) {
  return `community:${ownerId}:menu`;
}

export function isCommunityHubInteraction(interaction, ownerId) {
  return (interaction.customId || "") === communityMenuCustomId(ownerId);
}

export function buildCommunitySelectRow(ownerId, selected = "leaderboard") {
  return new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId(communityMenuCustomId(ownerId))
      .setPlaceholder("Switch view…")
      .addOptions(
        COMMUNITY_VIEWS.map((view) => ({
          label: view.label,
          value: view.value,
          description: view.description,
          default: view.value === selected,
        })),
      ),
  );
}

function isValidUsername(value) {
  const clean = String(value || "").trim();
  if (!clean) return false;
  if (/^user\d+$/i.test(clean)) return false;
  if (clean.toLowerCase() === "client") return false;
  return true;
}

async function enrichLeaderboardEntries(entries) {
  const missingIds = [];

  const seeded = entries.map((entry) => {
    const userId = entry.userId ?? entry.user_id;
    const rep = entry.count ?? entry.rep ?? entry.reputation ?? 0;
    const username = isValidUsername(entry.username)
      ? entry.username.trim()
      : isValidUsername(entry.displayName)
        ? entry.displayName.trim()
        : "";

    if (!username && userId) missingIds.push(userId);
    return { userId, rep, username };
  });

  if (!missingIds.length) return seeded.filter((entry) => entry.username);

  const resolved = await fetchVortexUsernamesByIds(missingIds);
  return seeded
    .map((entry) => ({
      ...entry,
      username: entry.username || resolved.get(Number(entry.userId)) || "",
    }))
    .filter((entry) => isValidUsername(entry.username));
}

function formatForumThread(thread, nameMap) {
  const authorId = Number(thread.authorUserId);
  const author = nameMap.get(authorId) || `User ${authorId || "?"}`;
  const title = String(thread.title || "Untitled").slice(0, 80);
  const replies = thread.replyCount ?? thread.replies ?? 0;
  const likes = thread.likeCount ?? thread.likes ?? 0;
  return `**${title}** · ${author} · ${replies} replies · ${likes} likes`;
}

function formatActivityLine(event, nameMap) {
  const userId = Number(event.userId);
  const username = nameMap.get(userId) || `User ${userId}`;
  const profileUrl = `${config.vortexUrl}/users/${userId}/profile`;
  const delta = Number(event.delta) || 0;
  const sign = delta >= 0 ? "+" : "";
  const when = event.at ? `<t:${Math.floor(Number(event.at) / 1000)}:R>` : "recently";
  return `${sign}${delta} rep → [${username}](${profileUrl}) · ${when}`;
}

export async function buildLeaderboardPayload(ownerId, limit = 10) {
  const data = await fetchVortex07Leaderboard(limit);
  const entries = data.results ?? data.entries ?? data.leaderboard ?? [];

  if (!entries.length) {
    return {
      embeds: [
        vortexEmbed({
          title: "Reputation leaderboard",
          description: "_No entries yet. Be the first to give rep on playvortex.io!_",
        }),
      ],
      components: [buildCommunitySelectRow(ownerId, "leaderboard")],
    };
  }

  const enriched = await enrichLeaderboardEntries(entries.slice(0, limit));
  if (!enriched.length) {
    return {
      embeds: [
        errorEmbed(
          "Reputation leaderboard",
          "Could not resolve player names right now.",
        ),
      ],
      components: [buildCommunitySelectRow(ownerId, "leaderboard")],
    };
  }

  const lines = enriched.map((entry, index) => {
    const medal =
      index === 0 ? "🥇" : index === 1 ? "🥈" : index === 2 ? "🥉" : `**${index + 1}.**`;
    const profileUrl = `${config.vortexUrl}/profile/${encodeURIComponent(entry.username)}`;
    return `${medal} [${entry.username}](${profileUrl}) — **${entry.rep}** rep`;
  });

  return {
    embeds: [
      vortexEmbed({
        title: "Reputation leaderboard",
        description: lines.join("\n"),
        fields: [{ name: "Play", value: `[playvortex.io](${LINKS.playvortex})` }],
      }),
    ],
    components: [buildCommunitySelectRow(ownerId, "leaderboard")],
  };
}

export async function buildActivityPayload(ownerId, limit = 10) {
  const data = await fetchV07Activity(limit);
  const events = data.events ?? [];

  if (!events.length) {
    return {
      embeds: [
        vortexEmbed({
          title: "Reputation activity",
          description: "_No recent activity yet. Give rep on playvortex.io with Vortex07!_",
          fields: [{ name: "Play", value: `[playvortex.io](${LINKS.playvortex})` }],
        }),
      ],
      components: [buildCommunitySelectRow(ownerId, "activity")],
    };
  }

  const ids = events.map((event) => Number(event.userId)).filter(Number.isFinite);
  const nameMap = await fetchVortexUsernamesByIds(ids);
  const lines = events.slice(0, limit).map((event) => formatActivityLine(event, nameMap));

  return {
    embeds: [
      vortexEmbed({
        title: "Reputation activity",
        description: lines.join("\n"),
        fields: [{ name: "Play", value: `[playvortex.io](${LINKS.playvortex})` }],
      }),
    ],
    components: [buildCommunitySelectRow(ownerId, "activity")],
  };
}

export async function buildForumPayload(ownerId, category, limit = 8) {
  const data = await fetchV07ForumThreads(category, limit);
  const threads = data.threads ?? [];
  const label = FORUM_LABELS[category] || category;
  const selected = `forum-${category}`;

  if (!threads.length) {
    return {
      embeds: [
        vortexEmbed({
          title: `Forum — ${label}`,
          description: "_No threads yet in this category._",
          fields: [{ name: "Play", value: `[playvortex.io](${LINKS.playvortex})` }],
        }),
      ],
      components: [buildCommunitySelectRow(ownerId, selected)],
    };
  }

  const authorIds = threads.map((thread) => Number(thread.authorUserId)).filter(Number.isFinite);
  const nameMap = await fetchVortexUsernamesByIds(authorIds);
  const lines = threads.slice(0, limit).map((thread) => formatForumThread(thread, nameMap));

  return {
    embeds: [
      vortexEmbed({
        title: `Forum — ${label}`,
        description: lines.join("\n"),
        fields: [
          {
            name: "Tip",
            value: "Open the forum in-game via Vortex07 on playvortex.io",
          },
        ],
      }),
    ],
    components: [buildCommunitySelectRow(ownerId, selected)],
  };
}

export async function renderCommunityView(view, ownerId) {
  if (view === "activity") {
    return { ok: true, payload: await buildActivityPayload(ownerId) };
  }
  if (view.startsWith("forum-")) {
    const category = view.replace("forum-", "");
    return { ok: true, payload: await buildForumPayload(ownerId, category) };
  }
  return { ok: true, payload: await buildLeaderboardPayload(ownerId) };
}
