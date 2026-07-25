import { logger } from "../../utils/logger.js";
import { pickFlavor } from "../utils/flair.js";
import {
  BODYGUARD_LINES,
  BODYGUARD_UNHINGED,
  BODYGUARD_NAG,
} from "./voice/index.js";
import { moodModifiers } from "./state/mood.js";
import { recordOwnerPing, getPingAttempts } from "./state/userMemory.js";
import { sleep } from "../utils/flair.js";
import { flavorText } from "./albuquerque.js";
import {
  roll,
  fillOwner,
  humanDelay,
  safeReply,
  safeReact,
  humanRespond,
  pickLine,
} from "./engine.js";

function pickIntensity(attempts, moodBias) {
  const r = Math.random() + moodBias;
  if (attempts >= 4) return "nuclear";
  if (attempts >= 3) return "heavy";
  if (attempts >= 2) return r < 0.45 ? "medium" : "heavy";
  if (r < 0.35) return "light";
  if (r < 0.75) return "medium";
  return "heavy";
}

export async function bodyguardMeltdown(message, ownerId) {
  const pinger = message.author;
  const attempts = recordOwnerPing(pinger.id);
  const mood = moodModifiers();
  const intensity = pickIntensity(attempts, mood.bodyguardBias);

  if (roll(0.55)) await safeReact(message, roll(0.5) ? "🛑" : "💀");

  const line = fillOwner(pickLine(pinger.id, BODYGUARD_LINES), ownerId);

  if (intensity !== "nuclear") {
    await safeReply(message, {
      content: `<@${pinger.id}> ${line}`.slice(0, 2000),
    });
    logger.log("BOT", `bodyguard ${intensity} (x${attempts}) → ${pinger.tag}`);
    return;
  }

  const unhinged = fillOwner(pickLine(pinger.id, BODYGUARD_UNHINGED), ownerId);
  const first = await safeReply(message, {
    content: `<@${pinger.id}> ${line}`.slice(0, 2000),
  });
  if (first && roll(0.45)) {
    await sleep(humanDelay());
    await first.reply({ content: flavorText(unhinged, 2000, { mode: "voice" }) }).catch(() => {});
  }
  logger.log("BOT", `bodyguard nuclear (x${getPingAttempts(pinger.id)}) → ${pinger.tag}`);
}

export async function bodyguardNag(message) {
  if (roll(0.4)) {
    await safeReact(message, "📛");
  } else {
    await humanRespond(message, BODYGUARD_NAG, { reactOnlyChance: 0.3 });
  }
}
