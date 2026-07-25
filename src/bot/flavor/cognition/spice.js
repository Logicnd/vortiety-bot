/**
 * Chaos layer — roasts, bits, dares, ratings. Makes chat less corporate.
 */
import { pickFlavor, sleep } from "../../utils/flair.js";
import { KNOWN_CHANNELS } from "../../lib/guild-snapshot.js";
import { QUIET_CHANNELS, isMasterUser } from "../constants.js";
import { roll, say, humanDelay, safeReact, onCooldown, armCooldown, mentionsBot } from "../engine.js";
import { sanitizeOutgoingMentions } from "./mentions.js";
import { isActiveDialogue } from "./dialogue.js";

const HOME = new Set([KNOWN_CHANNELS.chat, KNOWN_CHANNELS.showcase, KNOWN_CHANNELS.economy]);

function nameOf(message) {
  return message.member?.displayName || message.author.username;
}

function roastLine(name, text) {
  const snip = String(text).slice(0, 40);
  return pickFlavor([
    `${name} really typed "${snip}" with their whole chest`,
    `bro ${name}…`,
    `${name} said that like we asked`,
    `delete that ${name}`,
    `${name} cooking with gasoline`,
    `average ${name} message`,
    `I'm filing "${snip}" under crimes`,
    `${name} needs supervision`,
    `chat saw that ${name}. we all saw that`,
  ]);
}

function rateLine(name) {
  const score = Math.floor(Math.random() * 11);
  return pickFlavor([
    `${name} that was a solid **${score}/10**`,
    `rating: **${score}/10** — do better ${name}`,
    `judge panel says **${score}/10**`,
    `**${score}/10** and I'm being nice`,
  ]);
}

function bitLine(name) {
  return pickFlavor([
    `${name} started a bit. I'm finishing it`,
    `ok but what if we made this weird`,
    `plot twist incoming`,
    `I'm choosing violence today`,
    `${name} and the groupchat vs the world`,
    `this server runs on unhinged energy and I'm the generator`,
    `side quest unlocked`,
    `npc dialogue activated`,
  ]);
}

function challengeLine() {
  return pickFlavor([
    "someone say the most mid take possible",
    "hot take or kick (jk… unless)",
    "ratio me. I dare you",
    "post a W or declare cowardice",
    "one of you has to confess something dumb",
    "chat challenge: no 'lol' for 2 minutes. impossible",
    "flex something pointless. go",
  ]);
}

/**
 * Fun opportunistic replies — higher energy than engage.
 */
export async function trySpicePass(message) {
  if (!message.guild || message.author.bot) return false;
  if (QUIET_CHANNELS.has(message.channelId)) return false;
  if (!HOME.has(message.channelId)) return false;
  if (mentionsBot(message)) return false;
  if (message.mentions?.repliedUser?.id === message.client.user?.id) return false;
  if (isActiveDialogue(message.author.id)) return false;
  if (isMasterUser(message.author.id) && roll(0.55)) return false;

  const text = String(message.content || "").trim();
  if (!text || text.length > 220) return false;
  if (onCooldown("global", "spice", 28_000)) return false;

  const name = nameOf(message);
  const lower = text.toLowerCase();
  let chance = 0.06;
  let line = null;

  // Explicit fun bait
  if (/\b(roast me|rate (this|me)|be honest|judge me)\b/i.test(lower)) {
    chance = 0.95;
    line = /\brate\b/i.test(lower) ? rateLine(name) : roastLine(name, text);
  } else if (/\b(i'?m bored|dead chat|chat dead|anyone online)\b/i.test(lower)) {
    chance = 0.7;
    line = pickFlavor([
      challengeLine(),
      "bored? make it everyone's problem",
      `${name} diagnosed the corpse. autopsy starts now`,
    ]);
  } else if (/\b(war crime|warcrime|jail|arrest|mod)\b/i.test(lower)) {
    chance = 0.45;
    line = pickFlavor([
      `${name} documenting their own crimes again`,
      "noted for the tribunal",
      "mod-log is sweating",
    ]);
  } else if (text.length >= 8 && text.length <= 90 && roll(0.5)) {
    // random roast / bit on mid-length messages
    chance = 0.12;
    line = roll(0.5) ? roastLine(name, text) : bitLine(name);
  } else if (/\?$/.test(text) && text.length < 60) {
    chance = 0.1;
    line = pickFlavor([
      "good question. terrible timing",
      "thinking… nvm",
      `${name} asking the real ones`,
      "idk but I'm invested now",
    ]);
  }

  // Rare unprompted challenge into lively chat
  if (!line && roll(0.025)) {
    chance = 1;
    line = challengeLine();
  }

  if (!line || !roll(chance)) {
    // Still maybe react chaotically
    if (roll(0.08)) {
      const emojis = ["💀", "😭", "🔥", "🤨", "👁️", "🧠", "⚡"];
      await safeReact(message, pickFlavor(emojis));
      armCooldown("global", "spice", 20_000);
      return true;
    }
    return false;
  }

  armCooldown("global", "spice", 32_000);
  await sleep(humanDelay() * (0.35 + Math.random()));
  const content = sanitizeOutgoingMentions(String(line).slice(0, 300));

  if (roll(0.6)) {
    await message
      .reply({ content, allowedMentions: { parse: [], repliedUser: false } })
      .catch(() => say(message, content, { ping: false }));
  } else {
    await say(message, content, { ping: false });
  }
  return true;
}
