/**
 * Human engagement — jumps in, keeps chat alive, less "utility bot".
 */
import { pickFlavor, sleep } from "../../utils/flair.js";
import { KNOWN_CHANNELS } from "../../lib/guild-snapshot.js";
import { QUIET_CHANNELS, isMasterUser } from "../constants.js";
import { roll, say, humanDelay, safeReact, pickReact, onCooldown, armCooldown, mentionsBot } from "../engine.js";
import { gatherRecentChatContext, loadHotTopics } from "./memoryBank.js";
import { searchChatMemory, loadAnalysis } from "./analyzer.js";
import { pickVortexChitchat, answerAboutVortex, hasVortexLore } from "./vortexLore.js";
import { isActiveDialogue } from "./dialogue.js";
import { ch, sanitizeOutgoingMentions, safeAllowedMentions } from "./mentions.js";
import { recallAsSpeech, recentAsSpeech, topicFromSnippet } from "./paraphrase.js";

const ENGAGE_CHANNELS = new Set([
  KNOWN_CHANNELS.chat,
  KNOWN_CHANNELS.showcase,
  KNOWN_CHANNELS.economy,
  KNOWN_CHANNELS.leaks,
]);

let lastEngageAt = 0;
let lastKeepAliveAt = 0;
/** @type {Map<string, { count: number, lastAt: number, lastAuthor: string }>} */
const channelHeat = new Map();

function bumpHeat(message) {
  const id = message.channelId;
  const prev = channelHeat.get(id) || { count: 0, lastAt: 0, lastAuthor: "" };
  const sameBurst = Date.now() - prev.lastAt < 50_000;
  channelHeat.set(id, {
    count: sameBurst ? prev.count + 1 : 1,
    lastAt: Date.now(),
    lastAuthor: message.author.id,
  });
  return channelHeat.get(id);
}

function tooSoon(ms = 32_000) {
  return Date.now() - lastEngageAt < ms;
}

function wantsVortexTopic(text) {
  return /\b(vortex|v07|vortex07|devlog|progress|announcement|update soon|when update|wip|shipping)\b/i.test(
    text,
  );
}

function buildJoinLine(message, text) {
  const name = message.member?.displayName || message.author.username;
  const lower = text.toLowerCase();

  if (wantsVortexTopic(text) && hasVortexLore()) {
    return answerAboutVortex(text);
  }

  if (/\b(bored|dead chat|quiet|anyone here)\b/i.test(lower)) {
    return (
      pickVortexChitchat() ||
      pickFlavor([
        `${name} just declared chat dead. autopsy time`,
        "I'm here. y'all weren't",
        "say something unhinged or I'm leaving",
      ])
    );
  }

  if (/\b(lol|lmao|💀|😭)\b/i.test(lower) && roll(0.65)) {
    return pickFlavor(["💀", "real", "heh", "ok that landed", "I'm stealing that"]);
  }

  if (/\b(gm|good morning|morning)\b/i.test(lower)) {
    return pickFlavor([`gm ${name} sufferer`, `morning ${name}`, `${name} up? respected`]);
  }

  if (/\b(gn|good night)\b/i.test(lower)) {
    return pickFlavor([`gn ${name}`, "sleep. chat will still be dumb tomorrow"]);
  }

  const hits = searchChatMemory(text.slice(0, 40), { limit: 2 });
  if (hits[0] && hits[0].authorId !== message.author.id && roll(0.5)) {
    return pickFlavor([
      `echo chamber — ${recallAsSpeech(hits[0].authorName, hits[0].text)}`,
      `${hits[0].authorName} called it first. credit where due`,
    ]);
  }

  const topics = loadHotTopics();
  if (topics[0] && roll(0.4)) {
    return pickFlavor([
      `y'all won't shut up about **${topics[0].word}**`,
      `${name} feeding the **${topics[0].word}** brainrot`,
      `**${topics[0].word}** arc continues I guess`,
    ]);
  }

  if (roll(0.3) && hasVortexLore()) return pickVortexChitchat();

  return pickFlavor([
    `${name} typed that`,
    "fr",
    "wait",
    "continue",
    `${name} on one tonight`,
    "ok and?",
    "say it louder",
    "I'm logging that",
    "mid but go off",
    "bet",
    "wild",
    "chat is so back",
  ]);
}

function buildKeepAliveLine() {
  const recent = gatherRecentChatContext(4);
  const lore = pickVortexChitchat();
  const analysis = loadAnalysis();
  const loud = analysis?.topSpeakers?.[0];

  if (lore && roll(0.4)) return lore;

  if (recent[0] && roll(0.5)) {
    const topic = topicFromSnippet(recent[0].text);
    return pickFlavor([
      topic && topic !== "that"
        ? `${recent[0].authorName} left ${topic} hanging. coward behavior`
        : `${recent[0].authorName} left that hanging. coward behavior`,
      `we just gonna ignore what ${recent[0].authorName} said?`,
      `${recentAsSpeech(recent[0].authorName, recent[0].text)} — thoughts?`,
    ]);
  }

  if (loud && roll(0.35)) {
    return pickFlavor([
      `${loud.authorName} been carrying. the rest of you are NPCs`,
      `someone other than ${loud.authorName}. please`,
    ]);
  }

  return pickFlavor([
    "chat?",
    "yall alive or buffering",
    "silence is getting weird. someone sin",
    "drop a terrible opinion. for science",
    "I'm bored. entertain me",
    "lurkers typing… typing… chickened out",
    "this is a threat: say something interesting",
  ]);
}

export async function tryHumanEngage(message) {
  if (!message.guild || message.author.bot) return false;
  if (QUIET_CHANNELS.has(message.channelId)) return false;
  if (mentionsBot(message)) return false;
  if (message.mentions?.repliedUser?.id === message.client.user?.id) return false;
  if (isActiveDialogue(message.author.id)) return false;
  if (isMasterUser(message.author.id) && roll(0.55)) return false;

  const text = String(message.content || "").trim();
  if (!text || text.length > 280) return false;
  if (/^[\W_]+$/.test(text)) return false;

  const inHome = ENGAGE_CHANNELS.has(message.channelId);
  if (!inHome && !wantsVortexTopic(text)) return false;

  const heat = bumpHeat(message);

  let chance = inHome ? 0.14 : 0.05;
  if (wantsVortexTopic(text)) chance += 0.3;
  if (heat.count >= 3) chance += 0.15;
  if (heat.count >= 5) chance += 0.12;
  if (/\?$/.test(text)) chance += 0.08;
  if (text.length < 6) chance *= 0.5;
  if (tooSoon(28_000)) chance *= 0.2;
  if (onCooldown("global", "engage", 22_000)) return false;

  if (roll(0.28) && chance > 0.1) {
    if (roll(Math.min(0.9, chance))) {
      await safeReact(message, pickReact(roll(0.45) ? "laugh" : "hype"));
      lastEngageAt = Date.now();
      armCooldown("global", "engage", 18_000);
      return true;
    }
  }

  if (!roll(chance)) return false;

  armCooldown("global", "engage", 28_000);
  lastEngageAt = Date.now();

  const line = buildJoinLine(message, text);
  if (!line) return false;

  await sleep(humanDelay() * (0.35 + Math.random() * 0.7));
  const content = sanitizeOutgoingMentions(String(line).slice(0, 400), {
    allowUserIds: [message.author.id],
  });

  if (roll(0.65)) {
    await message
      .reply({
        content,
        allowedMentions: safeAllowedMentions({ repliedUser: false, users: [] }),
      })
      .catch(() => say(message, content, { ping: false }));
  } else {
    await say(message, content, { ping: false });
  }
  return true;
}

export async function tryKeepAlive(message) {
  if (message.channelId !== KNOWN_CHANNELS.chat) return false;
  if (Date.now() - lastKeepAliveAt < 5 * 60_000) return false;
  if (Date.now() - lastEngageAt < 60_000) return false;

  const heat = channelHeat.get(message.channelId);
  const quietRoom = !heat || Date.now() - heat.lastAt > 2.5 * 60_000;
  if (!quietRoom && !roll(0.035)) return false;
  if (quietRoom && !roll(0.07)) return false;
  if (onCooldown("global", "keepalive", 5 * 60_000)) return false;

  armCooldown("global", "keepalive", 5 * 60_000);
  lastKeepAliveAt = Date.now();
  lastEngageAt = Date.now();

  const line = sanitizeOutgoingMentions(String(buildKeepAliveLine()).slice(0, 400));
  await sleep(900 + Math.random() * 2200);
  await say(message, line, { ping: false });
  return true;
}

export async function tryEngagePass(message) {
  if (await tryHumanEngage(message)) return true;
  if (await tryKeepAlive(message)) return true;
  return false;
}
