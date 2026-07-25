import { MessageFlags } from "discord.js";
import { logger } from "../../utils/logger.js";
import { errorEmbed } from "./brand.js";
import {
  API_ERROR_FLAVOR,
  ERROR_FLAVOR,
  loadingEmbed,
  pickFlavor,
} from "./flair.js";

function isUnknownInteraction(error) {
  return error?.code === 10062;
}

function applyEphemeralFlags(ephemeral, payload = {}) {
  if (!ephemeral) return payload;
  return {
    ...payload,
    flags: (payload.flags ?? 0) | MessageFlags.Ephemeral,
  };
}

export async function defer(interaction, ephemeral = false, loadingLabel = null) {
  if (interaction.deferred || interaction.replied) return;
  await interaction.deferReply(applyEphemeralFlags(ephemeral));

  if (loadingLabel) {
    await interaction
      .editReply({ embeds: [loadingEmbed(loadingLabel)], content: null })
      .catch(() => {});
  }
}

export async function replyEmbeds(interaction, embeds, options = {}) {
  const { ephemeral = false, ...rest } = options;
  const payload = applyEphemeralFlags(ephemeral, { embeds, ...rest });

  try {
    if (interaction.deferred) {
      return await interaction.editReply({ embeds, ...rest });
    }
    if (interaction.replied) {
      return await interaction.followUp(payload);
    }
    return await interaction.reply(payload);
  } catch (error) {
    if (isUnknownInteraction(error)) return null;
    throw error;
  }
}

export async function replyError(interaction, title, description, { ephemeral = false, logContext = null } = {}) {
  if (logContext) {
    logger.error(`Command error: ${title}`, logContext.error || new Error(description), logContext);
  }

  const body = description || pickFlavor(ERROR_FLAVOR);

  return replyEmbeds(
    interaction,
    [errorEmbed(title, body)],
    { ephemeral },
  );
}

export async function replyApiError(interaction, title, error, context = {}) {
  logger.error(`API error: ${title}`, error, context);
  return replyError(
    interaction,
    title,
    pickFlavor(API_ERROR_FLAVOR),
    { ephemeral: context.ephemeral ?? false },
  );
}

/**
 * Wrap a command handler with defer + centralized error logging.
 */
export function withCommand(
  name,
  handler,
  { defer: shouldDefer = true, ephemeral = false, loading = null } = {},
) {
  return async (interaction) => {
    try {
      if (shouldDefer) {
        await defer(interaction, ephemeral, loading);
        await handler(interaction);
        return;
      }

      await handler(interaction);
    } catch (error) {
      if (isUnknownInteraction(error)) return;

      logger.error(`Unhandled /${name} error`, error, {
        userId: interaction.user?.id,
        guildId: interaction.guildId,
      });

      await replyError(
        interaction,
        "Command failed",
        pickFlavor(ERROR_FLAVOR),
        { ephemeral },
      ).catch(() => {});
    }
  };
}
