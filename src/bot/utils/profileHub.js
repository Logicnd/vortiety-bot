import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
} from "discord.js";
import {
  extractAvatarUrl,
  extractUsername,
  extractUserId,
  fetchAvatarDataUriById,
  fetchVortexUserById,
  fetchWithSession,
  formatUserList,
  sanitizeDisplayName,
} from "./vortexApi.js";
import {
  fetchV07ProfileViews,
  fetchV07Reputation,
  fetchV07Status,
  fetchV07Wallet,
} from "./vortex07Api.js";
import { profileUrlFor } from "./playerResolve.js";
import { vortexEmbed, errorEmbed } from "./brand.js";
import { avatarAttachmentFromDataUri } from "./avatarAttachment.js";
import config from "../../config.js";
import { formatVp } from "./currency.js";

export const PROFILE_VIEWS = [
  { label: "Overview", value: "overview", description: "Avatar & profile info" },
  { label: "Friends", value: "friends", description: "Browse your friends" },
  { label: "Friend requests", value: "requests", description: "Incoming requests" },
  { label: "Vortex07 stats", value: "stats", description: "Rep, views & status" },
];

export function profileMenuCustomId(ownerId) {
  return `profile:${ownerId}:menu`;
}

export function profileFriendsPrevId(ownerId) {
  return `profile:${ownerId}:friends:prev`;
}

export function profileFriendsNextId(ownerId) {
  return `profile:${ownerId}:friends:next`;
}

export function isProfileHubInteraction(interaction, ownerId) {
  const id = interaction.customId || "";
  return id.startsWith(`profile:${ownerId}:`);
}

export function buildSelectRow(ownerId, selected = "overview") {
  return new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId(profileMenuCustomId(ownerId))
      .setPlaceholder("Switch view…")
      .addOptions(
        PROFILE_VIEWS.map((view) => ({
          label: view.label,
          value: view.value,
          description: view.description,
          default: view.value === selected,
        })),
      ),
  );
}

function makeFriendPageButtons(ownerId, pageIndex, totalPages, forceDisabled = false) {
  if (totalPages <= 1) return null;

  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(profileFriendsPrevId(ownerId))
      .setLabel("◀")
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(forceDisabled || pageIndex <= 0),
    new ButtonBuilder()
      .setCustomId(`profile:${ownerId}:friends:page`)
      .setLabel(`${pageIndex + 1} / ${totalPages}`)
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(true),
    new ButtonBuilder()
      .setCustomId(profileFriendsNextId(ownerId))
      .setLabel("▶")
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(forceDisabled || pageIndex >= totalPages - 1),
  );
}

export function rawFriends(payload) {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.friends)) return payload.friends;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.results)) return payload.results;
  return [];
}

async function resolveFriend(raw) {
  const userId = extractUserId(raw);
  let username = extractUsername(raw);
  let avatarUrl = extractAvatarUrl(raw);

  if ((!username || !avatarUrl) && userId) {
    const profile = await fetchVortexUserById(userId).catch(() => null);
    username ||= profile?.username || "";
    avatarUrl ||= profile?.avatar_url || "";
  }

  return {
    userId,
    username: username || "Friend",
    avatarUrl,
  };
}

export function parseProfileRecord(profile, gate) {
  const username = sanitizeDisplayName(
    profile.username ||
      profile.display_name ||
      profile.raw?.username ||
      profile.raw?.display_name ||
      gate.session.username ||
      gate.linked?.username ||
      "",
  );
  const userId =
    profile.id ??
    profile.user_id ??
    profile.raw?.id ??
    profile.raw?.user_id ??
    gate.session.vortexUserId ??
    gate.linked?.vortexUserId ??
    null;

  return { username, userId };
}

export async function fetchLinkedProfile(interaction, gate) {
  const result = await fetchWithSession(interaction.user.id, "/api/external/me");
  if (!result.ok) {
    const username = sanitizeDisplayName(
      gate.linked?.username || gate.session?.username || "",
    );
    const userId = gate.linked?.vortexUserId ?? gate.session?.vortexUserId ?? null;

    if (username || userId) {
      const profileUrl = profileUrlFor(userId, username);
      const avatarDataUri = userId
        ? await fetchAvatarDataUriById(userId).catch(() => "")
        : "";
      const avatarAttachment = avatarAttachmentFromDataUri(
        avatarDataUri,
        `profile-${userId || username}`,
      );

      return {
        ok: true,
        profile: { username, id: userId },
        username,
        userId,
        profileUrl,
        avatarAttachment,
        fallbackAvatar: "",
        sessionStale: true,
      };
    }

    return {
      ok: false,
      error: errorEmbed(
        "Session expired",
        "Press **Sync now** in Vortex07 Settings on playvortex.io, then try again.",
      ),
    };
  }

  const parsed = parseProfileRecord(result.data, gate);
  if (!parsed.username) {
    return {
      ok: false,
      error: errorEmbed("Profile unavailable", "playvortex did not return a public username."),
    };
  }

  const profileUrl = profileUrlFor(parsed.userId, parsed.username);
  const avatarDataUri = parsed.userId
    ? await fetchAvatarDataUriById(parsed.userId).catch(() => "")
    : "";
  const avatarAttachment = avatarAttachmentFromDataUri(
    avatarDataUri,
    `profile-${parsed.userId || parsed.username}`,
  );
  const fallbackAvatar =
    result.data.avatar_url ||
    result.data.raw?.avatar_url ||
    result.data.raw?.avatarUrl ||
    "";

  return {
    ok: true,
    profile: result.data,
    ...parsed,
    profileUrl,
    avatarAttachment,
    fallbackAvatar,
  };
}

export async function buildOverviewPayload(gate, profileState, ownerId) {
  const { username, userId, profileUrl, avatarAttachment, fallbackAvatar } = profileState;

  const components = [buildSelectRow(ownerId, "overview")];

  return {
    embeds: [
      vortexEmbed({
        title: username,
        url: profileUrl,
        description: `[View playvortex profile](${profileUrl})`,
        fields: [
          { name: "User ID", value: userId ? String(userId) : "—", inline: true },
          {
            name: "Linked since",
            value: (gate.session.createdAt || gate.linked.createdAt)
              ? `<t:${Math.floor(new Date(gate.session.createdAt || gate.linked.createdAt).getTime() / 1000)}:R>`
              : "—",
            inline: true,
          },
        ],
        thumbnail: avatarAttachment
          ? { url: `attachment://${avatarAttachment.name}` }
          : fallbackAvatar
            ? { url: fallbackAvatar }
            : undefined,
      }),
    ],
    files: avatarAttachment ? [avatarAttachment] : [],
    components,
  };
}

async function buildFriendPagePayload(raw, pageIndex, totalPages, ownerId) {
  const friend = await resolveFriend(raw);
  const profileUrl = friend.userId
    ? `${config.vortexUrl}/users/${encodeURIComponent(String(friend.userId))}/profile`
    : config.vortexUrl;
  const avatarDataUri = friend.userId
    ? await fetchAvatarDataUriById(friend.userId).catch(() => "")
    : "";
  const avatarAttachment = avatarAttachmentFromDataUri(
    avatarDataUri,
    `friend-${friend.userId || pageIndex}`,
  );

  const components = [buildSelectRow(ownerId, "friends")];
  const pager = makeFriendPageButtons(ownerId, pageIndex, totalPages);
  if (pager) components.push(pager);

  return {
    embeds: [
      vortexEmbed({
        title: `${friend.username}`,
        url: profileUrl,
        description: friend.userId
          ? `[View playvortex profile](${profileUrl})`
          : "Friend profile",
        fields: [
          { name: "Friend", value: `${pageIndex + 1} of ${totalPages}`, inline: true },
          { name: "User ID", value: friend.userId ? String(friend.userId) : "—", inline: true },
        ],
        thumbnail: avatarAttachment
          ? { url: `attachment://${avatarAttachment.name}` }
          : friend.avatarUrl
            ? { url: friend.avatarUrl }
            : undefined,
      }),
    ],
    files: avatarAttachment ? [avatarAttachment] : [],
    components,
  };
}

export async function loadFriends(interaction) {
  const result = await fetchWithSession(interaction.user.id, "/api/external/friends");
  if (!result.ok) {
    return {
      ok: false,
      error: errorEmbed(
        "Could not load friends",
        result.data?.error || "Session expired. Press **Sync now** in Vortex07 Settings.",
      ),
    };
  }

  return { ok: true, friends: rawFriends(result.data) };
}

export async function buildFriendsPayload(interaction, ownerId, friends, pageIndex) {
  if (!friends.length) {
    return {
      embeds: [
        vortexEmbed({
          title: "Friends",
          description: "_No friends yet._",
        }),
      ],
      files: [],
      components: [buildSelectRow(ownerId, "friends")],
    };
  }

  const index = Math.max(0, Math.min(pageIndex, friends.length - 1));
  return buildFriendPagePayload(friends[index], index, friends.length, ownerId);
}

export async function buildRequestsPayload(interaction, ownerId) {
  const result = await fetchWithSession(
    interaction.user.id,
    "/api/external/friend-requests",
  );

  if (!result.ok) {
    return {
      ok: false,
      error: errorEmbed(
        "Could not load requests",
        result.data?.error ||
          "playvortex.io could not load requests right now. Press **Sync now** in Vortex07 Settings.",
      ),
    };
  }

  const payload = result.data;
  const requests = Array.isArray(payload)
    ? payload
    : payload?.requests ?? payload?.incoming ?? payload?.items ?? [];

  return {
    ok: true,
    payload: {
      embeds: [
        vortexEmbed({
          title: "Friend requests",
          description: formatUserList(requests, "_No pending requests._"),
          fields: [{ name: "Pending", value: String(requests.length), inline: true }],
        }),
      ],
      files: [],
      components: [buildSelectRow(ownerId, "requests")],
    },
  };
}

export async function buildStatsPayload(gate, profileState, ownerId) {
  const { username, userId, profileUrl } = profileState;
  const actorUserId = userId ?? gate.actorUserId;

  const fields = [
    { name: "Player", value: `**${username}**`, inline: true },
    { name: "User ID", value: actorUserId ? String(actorUserId) : "—", inline: true },
  ];

  if (actorUserId) {
    try {
      const [rep, statusRow, views, wallet] = await Promise.all([
        fetchV07Reputation(actorUserId, actorUserId),
        fetchV07Status(actorUserId).catch(() => ({ status: "" })),
        fetchV07ProfileViews(actorUserId).catch(() => ({ count: null })),
        fetchV07Wallet(actorUserId).catch(() => null),
      ]);

      fields.push(
        { name: "Reputation", value: String(rep.count ?? 0), inline: true },
        {
          name: "Profile views",
          value: views.count != null ? String(views.count) : "—",
          inline: true,
        },
      );

      if (wallet) {
        const streak = Number(wallet.streak) || 0;
        const streakNote = streak > 1 ? ` · ${streak}-day streak` : "";
        const dailyNote = wallet.canClaimDaily ? " · `/economy daily` ready!" : "";
        fields.push({
          name: "Vertex Points",
          value: `${formatVp(Number(wallet.balance) || 0)}${streakNote}${dailyNote}`,
          inline: true,
        });
      }

      const cosmetics = wallet?.cosmetics || {};
      const flair = [cosmetics.title?.name, cosmetics.badge?.name, cosmetics.frame?.name]
        .filter(Boolean)
        .join(" · ");
      if (flair) {
        fields.push({
          name: "Equipped flair",
          value: flair,
        });
      }

      const statusText = String(statusRow.status || "").trim();
      if (statusText) {
        fields.push({ name: "Status line", value: statusText.slice(0, 256) });
      }
    } catch {
      fields.push({ name: "Vortex07 stats", value: "Could not load right now" });
    }
  }

  return {
    embeds: [
      vortexEmbed({
        title: `${username} — Vortex07 stats`,
        url: profileUrl,
        description: profileUrl ? `[Open profile](${profileUrl})` : undefined,
        fields,
      }),
    ],
    files: [],
    components: [buildSelectRow(ownerId, "stats")],
  };
}

export async function renderProfileView(interaction, state, ownerId) {
  switch (state.view) {
    case "friends": {
      if (!state.friends) {
        const loaded = await loadFriends(interaction);
        if (!loaded.ok) {
          return { ok: false, error: loaded.error };
        }
        state.friends = loaded.friends;
      }
      return {
        ok: true,
        payload: await buildFriendsPayload(interaction, ownerId, state.friends, state.pageIndex),
      };
    }
    case "requests": {
      const result = await buildRequestsPayload(interaction, ownerId);
      if (!result.ok) return result;
      return { ok: true, payload: result.payload };
    }
    case "stats":
      return {
        ok: true,
        payload: await buildStatsPayload(state.gate, state.profileState, ownerId),
      };
    case "overview":
    default:
      return {
        ok: true,
        payload: await buildOverviewPayload(state.gate, state.profileState, ownerId),
      };
  }
}
