import { KNOWN_CHANNELS } from "../lib/guild-snapshot.js";
import { SUGGESTIONS } from "./voice/index.js";
import { roll, safeReact, pickLine } from "./engine.js";

export async function handleMiscThread(thread) {
  if (!thread.guild || thread.parentId !== KNOWN_CHANNELS.suggestions) return;

  const starter = await thread.fetchStarterMessage().catch(() => null);
  if (!starter || starter.author.bot) return;

  await safeReact(starter, roll(0.5) ? "📌" : "👀");
  if (roll(0.35)) {
    await starter
      .reply({
        content: pickLine(starter.author.id, SUGGESTIONS),
        allowedMentions: { parse: [] },
      })
      .catch(() => {});
  }
}

/** Per-channel reply tone tweaks — optional extra roll on top of triggers. */
export function channelReplyBias(channelId) {
  switch (channelId) {
    case KNOWN_CHANNELS.economy:
      return { reactOnlyBonus: 0.05, silentBonus: -0.02 };
    case KNOWN_CHANNELS.help:
      return { reactOnlyBonus: -0.05, silentBonus: 0.02 };
    case KNOWN_CHANNELS.showcase:
      return { reactOnlyBonus: 0.1, silentBonus: -0.05 };
    case KNOWN_CHANNELS.leaks:
      return { reactOnlyBonus: 0.15, silentBonus: 0.05 };
    default:
      return { reactOnlyBonus: 0, silentBonus: 0 };
  }
}

export { KNOWN_CHANNELS };
