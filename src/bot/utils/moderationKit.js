import { PermissionFlagsBits } from "discord.js";
import { canUseModeration, isOwner } from "../../utils/permissions.js";
import { modErrorEmbed, modSuccessEmbed } from "./brand.js";
import { defer, replyEmbeds, withCommand } from "./commandKit.js";
import { flavorModTitle, LOADING_LABELS } from "./flair.js";
import { logError } from "../../utils/logger.js";

export { PermissionFlagsBits };

const DURATION_UNITS = { m: 60_000, h: 3_600_000, d: 86_400_000 };
const MAX_TIMEOUT_MS = 28 * 86_400_000;

export function parseDuration(durationStr) {
  const match = String(durationStr || "").trim().match(/^(\d+)([mhd])$/i);
  if (!match) return null;

  const value = Number(match[1]);
  const unit = match[2].toLowerCase();
  if (!value || !DURATION_UNITS[unit]) return null;

  return value * DURATION_UNITS[unit];
}

export function formatDurationMs(ms) {
  if (!ms) return "0m";
  const days = Math.floor(ms / DURATION_UNITS.d);
  const hours = Math.floor((ms % DURATION_UNITS.d) / DURATION_UNITS.h);
  const minutes = Math.floor((ms % DURATION_UNITS.h) / DURATION_UNITS.m);

  const parts = [];
  if (days) parts.push(`${days}d`);
  if (hours) parts.push(`${hours}h`);
  if (minutes || !parts.length) parts.push(`${minutes}m`);
  return parts.join(" ");
}

export function modReason(interaction, optionName = "reason") {
  return interaction.options.getString(optionName)?.trim() || "No reason provided";
}

export function modActionFields({ target, moderatorId, reason, extra = [] }) {
  const tag = target.tag || target.username || "Unknown";
  const id = target.id || target.user?.id || "—";

  return [
    { name: "User", value: `${tag} (\`${id}\`)`, inline: true },
    { name: "Moderator", value: `<@${moderatorId}>`, inline: true },
    { name: "Reason", value: String(reason || "No reason provided").slice(0, 1024) },
    ...extra,
  ];
}

export async function assertModerator(interaction, actionLabel) {
  if (!interaction.guild) {
    await replyModError(interaction, "Guild only", `${actionLabel} can only be used in a server.`);
    return null;
  }

  if (!canUseModeration(interaction.user.id)) {
    await replyModError(
      interaction,
      "Permission denied",
      "You don't have permission to use moderation commands.",
    );
    return null;
  }

  return interaction.guild;
}

export async function assertBotPermission(interaction, permission, actionLabel) {
  const me = interaction.guild?.members?.me;
  if (!me?.permissions.has(permission)) {
    await replyModError(
      interaction,
      "Bot missing permission",
      `I need **${actionLabel}** permission to do that.`,
    );
    return false;
  }
  return true;
}

export async function fetchTargetMember(interaction, targetUser) {
  return interaction.guild.members.fetch(targetUser.id).catch(() => null);
}

export async function assertNotSelf(interaction, targetUser, actionLabel) {
  if (targetUser.id === interaction.user.id) {
    await replyModError(interaction, "Invalid target", `You can't ${actionLabel} yourself.`);
    return false;
  }
  return true;
}

export async function assertNotProtected(interaction, targetUser) {
  if (isOwner(targetUser.id) && !isOwner(interaction.user.id)) {
    await replyModError(interaction, "Protected user", "That user can't be moderated.");
    return false;
  }
  return true;
}

export async function requireGuildMember(interaction, targetUser) {
  const member = await fetchTargetMember(interaction, targetUser);
  if (!member) {
    await replyModError(interaction, "User not found", "That user is not in this server.");
    return null;
  }
  return member;
}

export async function assertMemberAction(interaction, member, action, flag) {
  if (!member[flag]) {
    await replyModError(
      interaction,
      `Can't ${action} user`,
      "Their role may be above mine or they have higher permissions.",
    );
    return false;
  }
  return true;
}

export async function replyModSuccess(interaction, title, fields) {
  return replyEmbeds(interaction, [
    modSuccessEmbed(flavorModTitle(title), null, { fields }),
  ]);
}

export async function replyModError(interaction, title, description) {
  return replyEmbeds(interaction, [modErrorEmbed(title, description)]);
}

export async function runModAction(interaction, label, fn) {
  try {
    await fn();
  } catch (error) {
    logError(`${label} failed`, error);
    await replyModError(
      interaction,
      `${label} failed`,
      "Something went wrong. Check my permissions and role hierarchy.",
    );
    return false;
  }
  return true;
}

export async function deferMod(interaction) {
  await defer(interaction, false);
}

/**
 * Standard moderation command wrapper: guild + role check, optional bot permission.
 */
export function withModCommand(
  name,
  handler,
  { permission = null, permissionLabel = "", actionLabel = name } = {},
) {
  return withCommand(
    name,
    async (interaction) => {
      const guild = await assertModerator(interaction, actionLabel);
      if (!guild) return;

      if (
        permission &&
        !(await assertBotPermission(interaction, permission, permissionLabel))
      ) {
        return;
      }

      await handler(interaction, guild);
    },
    { defer: true, ephemeral: false, loading: LOADING_LABELS.mod },
  );
}

export async function lockChannel(channel, locked = true) {
  const everyone = channel.guild.roles.everyone;
  await channel.permissionOverwrites.edit(everyone, {
    SendMessages: locked ? false : null,
    SendMessagesInThreads: locked ? false : null,
    CreatePublicThreads: locked ? false : null,
  });
}

export function parseUserIdInput(value) {
  const trimmed = String(value || "").trim();
  if (/^\d{17,20}$/.test(trimmed)) return trimmed;
  const mention = trimmed.match(/^<@!?(\d{17,20})>$/);
  return mention?.[1] ?? null;
}

export { MAX_TIMEOUT_MS };
