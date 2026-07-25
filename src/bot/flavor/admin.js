import { getAllSessions } from "../../utils/sessionStorage.js";
import {
  roll,
  humanRespond,
  safeReact,
  onCooldown,
} from "./engine.js";
import { staffStatusLine } from "./knowledge/responder.js";

const ADMIN_GOOD = [
  "W admin 🛡️",
  "good bot note taken staff",
  "appreciate you (staff edition)",
  "🫡 admin",
  "valid mod energy",
  "thanks for keeping order fr",
];

const ADMIN_STATUS = () => {
  const linked = getAllSessions().length;
  return [
    staffStatusLine(),
    `staff report: ${linked} linked. you're tier below owners but above chaos — respect`,
    `linked: ${linked}. admin on deck. masters still off-limits for member pings`,
  ];
};

const ADMIN_OVERRIDE = [
  "admin override — I'll chill but masters still win tiebreaks",
  "copy staff. bodyguard stays on for members not you",
  "override logged. you outrank chat not owners",
];

const ADMIN_BODYGUARD = [
  "you're staff — you can ping owners. I still bodyguard members tho",
  "admins pass. members don't. hierarchy.",
  "you're one below owner — you get the 🛡️ not the 👑",
];

const ADMIN_IDLE = [
  "🛡️",
  "staff?",
  "admin online?",
  "need something mod-related?",
  "yes admin",
];

export async function handleAdmin(message) {
  const id = message.author.id;
  const text = String(message.content || "").toLowerCase();

  if (/\b(good bot|best bot|who'?s a good bot)\b/i.test(text)) {
    if (!onCooldown(id, "a-good", 18_000)) {
      await humanRespond(message, ADMIN_GOOD, { reactKind: "staff", reactOnlyChance: 0.3 });
      return true;
    }
  }

  if (/\b(override|vortality override)\b/i.test(text)) {
    if (!onCooldown(id, "a-ovr", 30_000)) {
      await humanRespond(message, ADMIN_OVERRIDE, { reactOnlyChance: 0.2 });
      return true;
    }
  }

  if (/\b(status|report)\b/i.test(text) && text.length < 55) {
    if (!onCooldown(id, "a-stat", 35_000)) {
      const lines = ADMIN_STATUS();
      await humanRespond(message, () => lines[Math.floor(Math.random() * lines.length)], {
        reactOnlyChance: 0.2,
      });
      return true;
    }
  }

  if (/\b(bodyguard|hierarchy|staff pass)\b/i.test(text) && text.length < 60) {
    if (!onCooldown(id, "a-bg", 40_000)) {
      await humanRespond(message, ADMIN_BODYGUARD);
      return true;
    }
  }

  if (roll(0.05) && !onCooldown(id, "a-idle", 150_000)) {
    if (roll(0.5)) {
      await safeReact(message, "🛡️");
      return true;
    }
    await humanRespond(message, ADMIN_IDLE, { reactOnlyChance: 0.45, silentChance: 0.15 });
    return true;
  }

  return false;
}

/** Admins pinging owners — brief ack, no meltdown. */
export async function adminOwnerPingAck(message, ownerId) {
  if (!onCooldown(message.author.id, "a-ping-ok", 45_000)) {
    await humanRespond(message, [
      "staff ping noted",
      "admin pass 👍",
      "owners are yours to ping I guess",
      `yeah ${ownerId ? `<@${ownerId}>` : "they"}'re allowed to see that`,
    ], { reactKind: "staff", reactOnlyChance: 0.35, silentChance: 0.2 });
    return true;
  }
  if (roll(0.5)) await safeReact(message, "🛡️");
  return true;
}
