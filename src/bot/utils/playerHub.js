import { ActionRowBuilder, StringSelectMenuBuilder } from "discord.js";
import {
  searchVortexUsers,
  fetchVortexUserById,
  fetchAvatarDataUriById,
  extractAvatarUrl,
} from "./vortexApi.js";
import {
  fetchV07Guestbook,
  fetchV07PlayersBatch,
  fetchV07ProfileViews,
  fetchV07Reputation,
  fetchV07Status,
} from "./vortex07Api.js";
import { fetchVortexUsernamesByIds } from "./vortexApi.js";
import { profileUrlFor } from "./playerResolve.js";
import { getLinkContextAsync } from "./linkGate.js";
import { vortexEmbed, errorEmbed } from "./brand.js";
import { avatarAttachmentFromDataUri } from "./avatarAttachment.js";

export const PLAYER_VIEWS = [
  { label: "Overview", value: "overview", description: "Profile summary" },
  { label: "Reputation", value: "rep", description: "Rep count" },
  { label: "Status", value: "status", description: "Status line" },
  { label: "Profile views", value: "views", description: "View count" },
  { label: "Guestbook", value: "guestbook", description: "Recent entries" },
];

export function playerMenuCustomId(ownerId, playerId) {
  return `player:${ownerId}:${playerId}:menu`;
}

export function isPlayerHubInteraction(interaction, ownerId, playerId) {
  return (interaction.customId || "") === playerMenuCustomId(ownerId, playerId);
}

export function buildPlayerSelectRow(ownerId, playerId, selected = "overview") {
  return new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId(playerMenuCustomId(ownerId, playerId))
      .setPlaceholder("Switch view…")
      .addOptions(
        PLAYER_VIEWS.map((view) => ({
          label: view.label,
          value: view.value,
          description: view.description,
          default: view.value === selected,
        })),
      ),
  );
}

function formatOnlineStatus(user) {
  if (!user) return "Unknown";
  if (user.is_online || user.online) return "Online";
  if (user.last_online_at) {
    const ts = Math.floor(new Date(user.last_online_at).getTime() / 1000);
    return `Last online <t:${ts}:R>`;
  }
  return "Offline";
}

function formatGuestbookEntry(entry, nameMap) {
  const authorId = Number(entry.authorUserId ?? entry.userId);
  const author = nameMap.get(authorId) || entry.authorName || `User ${authorId || "?"}`;
  const message = String(entry.message || entry.text || "").trim().slice(0, 200);
  const when = entry.at || entry.createdAt;
  const ts = when ? `<t:${Math.floor(new Date(when).getTime() / 1000)}:R>` : "";

  return `**${author}**${ts ? ` · ${ts}` : ""}\n${message || "_empty_"}`;
}

async function resolvePlayerAvatar(player, rawUser = null) {
  let fallbackAvatar = extractAvatarUrl(rawUser) || rawUser?.avatar_url || "";

  if (!fallbackAvatar && player.id) {
    const profile = rawUser || (await fetchVortexUserById(player.id).catch(() => null));
    fallbackAvatar = profile?.avatar_url || "";
  }

  const avatarDataUri = player.id
    ? await fetchAvatarDataUriById(player.id).catch(() => "")
    : "";
  const avatarAttachment = avatarAttachmentFromDataUri(
    avatarDataUri,
    `player-${player.id || player.username}`,
  );

  const thumbnail = avatarAttachment
    ? { url: `attachment://${avatarAttachment.name}` }
    : fallbackAvatar
      ? { url: fallbackAvatar }
      : undefined;

  return {
    thumbnail,
    files: avatarAttachment ? [avatarAttachment] : [],
  };
}

function applyAvatarToPayload(payload, avatar) {
  if (!avatar.thumbnail) return payload;

  return {
    ...payload,
    files: avatar.files,
    embeds: payload.embeds.map((embed, index) =>
      index === 0 ? { ...embed, thumbnail: avatar.thumbnail } : embed,
    ),
  };
}

export async function buildPlayerOverviewPayload(player, actorUserId, ownerId, rawUser = null) {
  const profileUrl = profileUrlFor(player.id, player.username);
  const fields = [
    { name: "User ID", value: String(player.id), inline: true },
    { name: "Status", value: formatOnlineStatus(rawUser), inline: true },
  ];

  try {
    const batch = await fetchV07PlayersBatch([player.id], actorUserId);
    const row = (batch.results ?? []).find((entry) => Number(entry.userId) === player.id);
    if (row) {
      fields.push(
        { name: "Vortex07 rep", value: String(row.count ?? 0), inline: true },
      );
      const statusLine = String(row.status || "").trim();
      if (statusLine) {
        fields.push({ name: "Status line", value: statusLine.slice(0, 256) });
      }
    }
  } catch {
    // optional enrichment
  }

  return {
    embeds: [
      vortexEmbed({
        title: player.username,
        url: profileUrl,
        description: `[View profile](${profileUrl})`,
        fields,
      }),
    ],
    components: [buildPlayerSelectRow(ownerId, player.id, "overview")],
  };
}

export async function buildPlayerRepPayload(player, actorUserId, ownerId) {
  const profileUrl = profileUrlFor(player.id, player.username);
  const rep = await fetchV07Reputation(player.id, actorUserId);

  const fields = [
    { name: "User ID", value: String(player.id), inline: true },
    { name: "Reputation", value: String(rep.count ?? 0), inline: true },
  ];

  if (Number(actorUserId) === Number(player.id)) {
    fields.push({
      name: "Your vote",
      value: rep.hasVoted ? "You gave rep" : "Not yet",
      inline: true,
    });
  }

  return {
    embeds: [
      vortexEmbed({
        title: `${player.username} — reputation`,
        url: profileUrl,
        description: `[View profile](${profileUrl})`,
        fields,
      }),
    ],
    components: [buildPlayerSelectRow(ownerId, player.id, "rep")],
  };
}

export async function buildPlayerStatusPayload(player, ownerId) {
  const profileUrl = profileUrlFor(player.id, player.username);
  const data = await fetchV07Status(player.id);
  const status = String(data.status || "").trim();

  return {
    embeds: [
      vortexEmbed({
        title: `${player.username}'s status`,
        url: profileUrl,
        description: status || "_No status set._",
        fields: [{ name: "User ID", value: String(player.id), inline: true }],
      }),
    ],
    components: [buildPlayerSelectRow(ownerId, player.id, "status")],
  };
}

export async function buildPlayerViewsPayload(player, ownerId) {
  const profileUrl = profileUrlFor(player.id, player.username);
  const data = await fetchV07ProfileViews(player.id);

  return {
    embeds: [
      vortexEmbed({
        title: `${player.username}'s profile views`,
        url: profileUrl,
        description: `**${data.count ?? 0}** views tracked by Vortex07`,
        fields: [{ name: "User ID", value: String(player.id), inline: true }],
      }),
    ],
    components: [buildPlayerSelectRow(ownerId, player.id, "views")],
  };
}

export async function buildPlayerGuestbookPayload(player, ownerId, limit = 5) {
  const profileUrl = profileUrlFor(player.id, player.username);
  const data = await fetchV07Guestbook(player.id, limit);
  const entries = data.entries ?? [];

  if (!entries.length) {
    return {
      embeds: [
        vortexEmbed({
          title: `${player.username}'s guestbook`,
          url: profileUrl,
          description: "_No entries yet._",
        }),
      ],
      components: [buildPlayerSelectRow(ownerId, player.id, "guestbook")],
    };
  }

  const authorIds = entries
    .map((entry) => Number(entry.authorUserId ?? entry.userId))
    .filter(Number.isFinite);
  const nameMap = await fetchVortexUsernamesByIds(authorIds);
  const body = entries.slice(0, limit).map((entry) => formatGuestbookEntry(entry, nameMap)).join("\n\n");

  return {
    embeds: [
      vortexEmbed({
        title: `${player.username}'s guestbook`,
        url: profileUrl,
        description: body.slice(0, 4000),
      }),
    ],
    components: [buildPlayerSelectRow(ownerId, player.id, "guestbook")],
  };
}

export async function resolvePlayerRaw(player) {
  return fetchVortexUserById(player.id).catch(() => null);
}

export async function renderPlayerView(state, ownerId) {
  const { player, actorUserId, view, rawUser } = state;

  let result;
  switch (view) {
    case "rep":
      result = {
        ok: true,
        payload: await buildPlayerRepPayload(player, actorUserId, ownerId),
      };
      break;
    case "status":
      result = {
        ok: true,
        payload: await buildPlayerStatusPayload(player, ownerId),
      };
      break;
    case "views":
      result = {
        ok: true,
        payload: await buildPlayerViewsPayload(player, ownerId),
      };
      break;
    case "guestbook":
      result = {
        ok: true,
        payload: await buildPlayerGuestbookPayload(player, ownerId),
      };
      break;
    case "overview":
    default:
      result = {
        ok: true,
        payload: await buildPlayerOverviewPayload(player, actorUserId, ownerId, rawUser),
      };
  }

  if (!result.ok) return result;

  const avatar = await resolvePlayerAvatar(player, rawUser);
  return {
    ok: true,
    payload: applyAvatarToPayload(result.payload, avatar),
  };
}

export async function searchPlayerForHub(query) {
  const trimmed = String(query || "").trim();

  if (/^\d+$/.test(trimmed)) {
    const id = Number(trimmed);
    const profile = await fetchVortexUserById(id).catch(() => null);
    if (profile?.username) {
      return { ok: true, player: { id, username: profile.username }, rawUser: profile };
    }
    return { ok: true, player: { id, username: `User ${id}` }, rawUser: profile };
  }

  const results = await searchVortexUsers(trimmed);
  const exact = results.find(
    (row) =>
      String(row.username || row.display_name || "").toLowerCase() === trimmed.toLowerCase(),
  );
  const user = exact || results[0];
  if (!user) {
    return {
      ok: false,
      error: errorEmbed("Player not found", `No player found for **${trimmed}**.`),
    };
  }

  const id = Number(user.id ?? user.user_id);
  const username = user.username || user.display_name || trimmed;
  return { ok: true, player: { id, username }, rawUser: user };
}

export async function getActorUserId(interaction) {
  return (await getLinkContextAsync(interaction.user.id)).actorUserId;
}
