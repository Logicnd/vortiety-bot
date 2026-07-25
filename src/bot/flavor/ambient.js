import { KNOWN_CHANNELS } from "../lib/guild-snapshot.js";
import {
  AMBIENT,
  CHAT_VIBE,
  COMMANDS_NUDGE,
  ECONOMY_CHAN,
  HELP_CHAN,
  SHOWCASE_CHAN,
  LEAKS,
  UPDATES,
  START_HERE,
} from "./voice/index.js";
import { isMasterUser } from "./constants.js";
import { AMBIENT_GLOBAL_MS } from "./constants.js";
import { getMood } from "./state/mood.js";
import { roll, say, pickLine, onCooldown, armCooldown, hourBucket, isWeekend } from "./engine.js";

const CHANNEL_AMBIENT = {
  [KNOWN_CHANNELS.chat]: { pool: CHAT_VIBE, rate: 0.005, key: "chat-amb" },
  [KNOWN_CHANNELS.commands]: { pool: COMMANDS_NUDGE, rate: 0.003, key: "cmd-amb" },
  [KNOWN_CHANNELS.economy]: { pool: ECONOMY_CHAN, rate: 0.004, key: "econ-amb" },
  [KNOWN_CHANNELS.help]: { pool: HELP_CHAN, rate: 0.003, key: "help-amb" },
  [KNOWN_CHANNELS.showcase]: { pool: SHOWCASE_CHAN, rate: 0.004, key: "show-amb" },
  [KNOWN_CHANNELS.leaks]: { pool: LEAKS, rate: 0.006, key: "leak-amb" },
  [KNOWN_CHANNELS.updates]: { pool: UPDATES, rate: 0.003, key: "upd-amb" },
  [KNOWN_CHANNELS["start-here"]]: { pool: START_HERE, rate: 0.002, key: "start-amb" },
};

function timeAmbientPool() {
  const bucket = hourBucket();
  const mood = getMood();
  if (bucket === "night" && roll(0.3)) {
    return ["night grind?", "still here at this hour?", "go sleep (after daily)", ...AMBIENT];
  }
  if (bucket === "morning" && roll(0.25)) {
    return ["gm chat", "morning daily warriors", "early vp grind", ...AMBIENT];
  }
  if (isWeekend() && roll(0.2)) {
    return ["weekend retro hours", "touch grass later maybe", ...AMBIENT];
  }
  if (mood === "unhinged" && roll(0.15)) {
    return ["I have opinions", "silence is suspicious", "someone ping me for fun", ...AMBIENT];
  }
  return AMBIENT;
}

export async function ambientVibe(message) {
  if (isMasterUser(message.author.id)) return;

  const ch = message.channelId;
  const cfg = CHANNEL_AMBIENT[ch];

  if (cfg && roll(cfg.rate) && !onCooldown(`global:${cfg.key}`, "ambient", AMBIENT_GLOBAL_MS)) {
    armCooldown(`global:${cfg.key}`, "ambient", AMBIENT_GLOBAL_MS);
    await say(message, pickLine("global", cfg.pool), { ping: false });
    return;
  }

  if (ch !== KNOWN_CHANNELS.chat) return;

  // Soft ambient only — real chit-chat is handled by cognition/engage.js
  const rate = getMood() === "hyped" ? 0.01 : getMood() === "grumpy" ? 0.004 : 0.007;
  if (roll(rate) && !onCooldown("global", "idle", AMBIENT_GLOBAL_MS)) {
    armCooldown("global", "idle", AMBIENT_GLOBAL_MS);
    const pool = timeAmbientPool();
    await say(message, pickLine("global", pool), { ping: false });
  }
}
