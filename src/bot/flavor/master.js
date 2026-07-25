import { getAllSessions } from "../../utils/sessionStorage.js";
import {
  MASTER_GOOD,
  MASTER_OVERRIDE,
  MASTER_IDLE,
  MASTER_BODYGUARD,
  MASTER_EASTER,
  MASTER_RARE,
} from "./voice/index.js";
import {
  noteMasterActivity,
  bothMastersRecentlyActive,
} from "./state/userMemory.js";
import {
  roll,
  humanRespond,
  safeReact,
  onCooldown,
} from "./engine.js";

function masterStatusLines(linked) {
  return [
    `${linked} people linked rn. I'm fine. you?`,
    `linked: ${linked}. bodyguard online. we're good`,
    `${linked} sessions. nobody's pinged you in like 5 min so we're winning`,
    `status: alive. links: ${linked}. drama: pending`,
    `${linked} linked accounts. vp economy breathing`,
    `report: ${linked} links. meltdowns today: several probably`,
    `linked count ${linked}. vortex07 still standing`,
    `sessions ${linked}. mood: bodyguard`,
  ];
}

export async function handleMaster(message) {
  const id = message.author.id;
  const text = String(message.content || "").toLowerCase();
  noteMasterActivity(id);

  if (/\b(good bot|best bot|who'?s a good bot)\b/i.test(text)) {
    if (!onCooldown(id, "m-good", 15_000)) {
      await humanRespond(message, MASTER_GOOD, { reactKind: "yes", reactOnlyChance: 0.35 });
      return true;
    }
  }

  if (/\b(override|vortality override)\b/i.test(text)) {
    if (!onCooldown(id, "m-ovr", 25_000)) {
      await humanRespond(message, MASTER_OVERRIDE, { reactOnlyChance: 0.15 });
      return true;
    }
  }

  if (/\b(status|report)\b/i.test(text) && text.length < 50) {
    if (!onCooldown(id, "m-stat", 40_000)) {
      const linked = getAllSessions().length;
      await humanRespond(message, () => masterStatusLines(linked)[Math.floor(Math.random() * 8)], {
        reactOnlyChance: 0.25,
      });
      return true;
    }
  }

  if (/\b(bodyguard|protect me)\b/i.test(text) && text.length < 45) {
    if (!onCooldown(id, "m-bg", 35_000)) {
      await humanRespond(message, MASTER_BODYGUARD);
      return true;
    }
  }

  if (bothMastersRecentlyActive() && roll(0.04) && !onCooldown(id, "m-both", 300_000)) {
    await humanRespond(message, MASTER_EASTER, { reactOnlyChance: 0.4, silentChance: 0.15 });
    return true;
  }

  if (roll(0.003) && !onCooldown(id, "m-rare", 600_000)) {
    await humanRespond(message, MASTER_RARE, { reactOnlyChance: 0.2, silentChance: 0.1 });
    return true;
  }

  if (roll(0.07) && !onCooldown(id, "m-idle", 120_000)) {
    if (roll(0.55)) {
      await safeReact(message, "👑");
      return true;
    }
    await humanRespond(message, MASTER_IDLE, { reactOnlyChance: 0.5, silentChance: 0.2 });
    return true;
  }

  return false;
}
