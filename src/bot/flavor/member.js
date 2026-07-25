import { BOT_PING } from "./voice/index.js";
import {
  humanRespond,
  onCooldown,
  contentLower,
  mentionsBot,
} from "./engine.js";
import { tryHandleSpeechQuirkRequest } from "./speechQuirks/handler.js";
import { isActiveDialogue } from "./cognition/dialogue.js";
import { tryCognitiveReply } from "./cognition/brain.js";

/** Fallback triggers + @bot — most chat handled by dictionary without ping. */
export async function handleGeneralTriggers(message) {
  const authorId = message.author.id;
  const text = contentLower(message);
  const replyToBot = message.mentions?.repliedUser?.id === message.client.user?.id;

  // Active multi-turn → cognition again (never dumb BOT_PING mid-convo)
  if ((replyToBot || isActiveDialogue(authorId)) && !mentionsBot(message)) {
    if (await tryCognitiveReply(message)) return true;
  }

  if (mentionsBot(message) && !onCooldown(authorId, "bot")) {
    if (await tryHandleSpeechQuirkRequest(message)) return true;

    const stripped = text.replace(/<@[!&]?\d+>/g, "").trim();
    // Substantive @bot messages → dictionary / cognitive handlers
    if (stripped.length > 10) return false;

    // Last-resort short ping ack only
    await humanRespond(message, BOT_PING, { reactOnlyChance: 0.25, silentChance: 0.04 });
    return true;
  }

  return false;
}
