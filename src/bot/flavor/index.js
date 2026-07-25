import config from "../../config.js";
import { logger } from "../../utils/logger.js";
import { lexiconStats } from "./dictionary/matcher.js";
import {
  getProtectedOwnerIds,
  shouldBodyguardPinger,
  isMasterUser,
  isAdminUser,
  QUIET_CHANNELS,
  BODYGUARD_COOLDOWN_MS,
} from "./constants.js";
import {
  cooldownRemaining,
  armCooldown,
  onCooldown,
  getPingedProtectedOwner,
} from "./engine.js";
import { bodyguardMeltdown, bodyguardNag } from "./bodyguard.js";
import { handleMaster } from "./master.js";
import { handleAdmin, adminOwnerPingAck } from "./admin.js";
import { handleDictionary } from "./dictionaryHandler.js";
import { handleGeneralTriggers } from "./member.js";
import { handleMemberStaffPhrases } from "./memberPhrases.js";
import { ambientVibe } from "./ambient.js";
import { handleMiscThread } from "./channels.js";
import { noteMessage, pruneMemory, bootFlavorMemory, getMemoryStats, flushMemory } from "./state/userMemory.js";
import { getSpeechQuirkStats } from "./speechQuirks/state.js";
import { tryHandleSpeechQuirkRequest } from "./speechQuirks/handler.js";
import { tickMood } from "./state/mood.js";
import { tryCognitiveReply } from "./cognition/brain.js";
import { tryGeminiReply, geminiEnabled } from "./cognition/gemini.js";
import { noteLiveChat, startGuildMind } from "./cognition/guildMind.js";
import { getMemoryRoot } from "./cognition/memoryBank.js";
import { tryEngagePass } from "./cognition/engage.js";
import { trySpicePass } from "./cognition/spice.js";
import { tryOwnerMassPing } from "./cognition/ownerMassPing.js";
import { tryOwnerProxyControl } from "./cognition/ownerProxy.js";
import { tryOwnerBrain } from "./cognition/ownerBrain.js";
import { tryWatchlistScan } from "./cognition/watchlist.js";
import { tryLanguagePass } from "./cognition/languageHandler.js";

export async function handleMiscMessage(message) {
  if (!message.guild || message.author.bot) return;
  if (QUIET_CHANNELS.has(message.channelId)) return;

  tickMood();
  noteMessage(message.author.id, {
    displayName: message.member?.displayName || message.author.username,
    content: message.content,
  });
  noteLiveChat(message);
  // Keyword watches — never blocks the rest of the pipeline
  tryWatchlistScan(message).catch(() => {});
  if (Math.random() < 0.008) flushMemory();
  else if (Math.random() < 0.01) pruneMemory();

  // Owner proxy grants + elevated "say …"
  if (await tryOwnerProxyControl(message)) return;
  // Owner / proxy @everyone / @here / role pings
  if (await tryOwnerMassPing(message)) return;
  // Advanced NL brain — digests / remember / watch / search
  if (await tryOwnerBrain(message)) return;

  const authorId = message.author.id;
  const pingedOwner = getPingedProtectedOwner(message, getProtectedOwnerIds());

  if (pingedOwner && shouldBodyguardPinger(authorId, pingedOwner)) {
    if (cooldownRemaining(authorId, "bodyguard") > 0) {
      if (!onCooldown(authorId, "bodyguard-nag", 20_000)) {
        await bodyguardNag(message);
      }
      return;
    }
    armCooldown(authorId, "bodyguard", BODYGUARD_COOLDOWN_MS);
    await bodyguardMeltdown(message, pingedOwner);
    return;
  }

  // Admin pinged owner — allowed, optional light ack
  if (pingedOwner && isAdminUser(authorId)) {
    if (await adminOwnerPingAck(message, pingedOwner)) return;
  }

  if (isMasterUser(authorId)) {
    if (await handleMaster(message)) return;
  } else if (isAdminUser(authorId)) {
    if (await handleAdmin(message)) return;
  }

  if (await handleMemberStaffPhrases(message)) return;
  // Language / translate / word glossary
  if (await tryLanguagePass(message)) return;
  if (await tryHandleSpeechQuirkRequest(message)) return;
  // Local structured brain first (ids, mentions, short social)
  if (await tryCognitiveReply(message)) return;
  // Free Gemini for @ / reply questions (dump memory as context)
  if (await tryGeminiReply(message)) return;
  // If Gemini fails/quota — still answer locally so @ never goes silent
  if (await tryCognitiveReply(message, { forceLocal: true })) return;
  if (await handleDictionary(message)) return;
  if (await handleGeneralTriggers(message)) return;

  // Chaos first — roasts / bits / challenges
  if (await trySpicePass(message)) return;
  // Then normal engage / keep-alive
  if (await tryEngagePass(message)) return;

  await ambientVibe(message);
}

export { handleMiscThread };

export function registerServerFlavor(client) {
  client.on("messageCreate", (message) => {
    handleMiscMessage(message).catch((e) => logger.warn("serverFlavor", e));
  });

  client.on("threadCreate", (thread) => {
    handleMiscThread(thread).catch((e) => logger.warn("serverFlavor thread", e));
  });

  bootFlavorMemory();
  startGuildMind(client);
  const mem = getMemoryStats();
  const quirks = getSpeechQuirkStats();
  const stats = lexiconStats();

  logger.info(
    `server flavor on · masters ${getProtectedOwnerIds().join(", ")} · admins ${config.adminIds.join(", ") || "none"} · dict ${stats.lexicons} lex / ${stats.terms?.toLocaleString()} terms · memory ${mem.users} users / boot #${mem.bootCount} · quirks ${quirks.count} · guildMind ${getMemoryRoot()} · gemini ${geminiEnabled() ? "on" : "off"}`,
  );
}
