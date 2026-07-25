import { getLinkedAccount, getUserSession, hydrateUserFromCloud } from "../../utils/sessionStorage.js";
import { errorEmbed } from "./brand.js";
import { LINKS } from "./brand.js";
import { replyEmbeds } from "./commandKit.js";

export function getLinkContext(discordUserId) {
  const linked = getLinkedAccount(discordUserId);
  const session = getUserSession(discordUserId);
  return {
    linked,
    session,
    actorUserId: linked?.vortexUserId ?? session?.vortexUserId ?? null,
  };
}

export async function getLinkContextAsync(discordUserId) {
  await hydrateUserFromCloud(discordUserId);
  return getLinkContext(discordUserId);
}

export async function requireLinkedAccount(interaction) {
  const { linked, session, actorUserId } = await getLinkContextAsync(interaction.user.id);

  if (!linked?.username) {
    return {
      ok: false,
      reply: {
        embeds: [
          errorEmbed(
            "Account not linked",
            `Run \`/link\` and finish in Vortex07 Settings on [playvortex.io](${LINKS.playvortex}).`,
          ),
        ],
      },
    };
  }

  return { ok: true, linked, session, actorUserId };
}

export async function requireLiveSession(interaction) {
  const gate = await requireLinkedAccount(interaction);
  if (!gate.ok) return gate;

  let session = gate.session;
  if (!session?.session) {
    await hydrateUserFromCloud(interaction.user.id);
    session = getUserSession(interaction.user.id);
  }

  if (!session?.session) {
    return {
      ok: false,
      reply: {
        embeds: [
          errorEmbed(
            "Session expired",
            [
              `Linked as **${gate.linked.username}**, but the bot needs a fresh browser session.`,
              "",
              "Open **Vortex07 Settings → Sync now** on playvortex.io while signed in.",
            ].join("\n"),
          ),
        ],
      },
    };
  }

  return {
    ok: true,
    linked: gate.linked,
    session,
    actorUserId: gate.actorUserId ?? session?.vortexUserId ?? null,
  };
}

/** Apply gate result — returns true if blocked (caller should return). */
export async function applyGate(interaction, gate) {
  if (gate.ok) return false;
  await replyEmbeds(interaction, gate.reply.embeds);
  return true;
}
