import config from "../../config.js";
import { searchVortexUsers, sanitizeDisplayName, fetchVortexUserById } from "./vortexApi.js";
import { getLinkContextAsync } from "./linkGate.js";
import { errorEmbed } from "./brand.js";

/**
 * Resolve a username or numeric ID to a playvortex player record.
 * @returns {{ id: number, username: string, raw?: object } | null}
 */
export async function resolvePlayerQuery(query) {
  const trimmed = String(query || "").trim();
  if (!trimmed) return null;

  if (/^\d+$/.test(trimmed)) {
    const id = Number(trimmed);
    const profile = await fetchVortexUserById(id).catch(() => null);
    if (profile?.username) {
      return { id, username: profile.username, raw: profile };
    }
    return { id, username: `User ${id}`, raw: profile };
  }

  const results = await searchVortexUsers(trimmed);
  const exact = results.find(
    (row) =>
      String(row.username || row.display_name || "").toLowerCase() === trimmed.toLowerCase(),
  );
  const user = exact || results[0];
  if (!user) return null;

  const id = Number(user.id ?? user.user_id);
  const username = sanitizeDisplayName(user.username || user.display_name || trimmed);
  if (!Number.isFinite(id) || !username) return null;

  return { id, username, raw: user };
}

export function profileUrlFor(userId, username) {
  if (userId) {
    return `${config.vortexUrl}/users/${encodeURIComponent(String(userId))}/profile`;
  }
  return `${config.vortexUrl}/profile/${encodeURIComponent(username)}`;
}

export async function resolvePlayerOrSelf(interaction, query) {
  const { linked, actorUserId } = await getLinkContextAsync(interaction.user.id);

  if (query) {
    try {
      return await resolvePlayerQuery(query);
    } catch {
      return null;
    }
  }

  if (linked?.username && actorUserId) {
    return { id: actorUserId, username: linked.username };
  }

  return null;
}

export function playerNotFoundEmbed(query) {
  return errorEmbed(
    "Player not found",
    query
      ? `No player found for **${query}**.`
      : "Link your account with `/link` or specify a username.",
  );
}
