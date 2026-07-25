import { ActivityType } from "discord.js";
import { vortexEmbed, VORTEX_PURPLE, ICONS, LINKS } from "./brand.js";

const SPINNER = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];

export function pickFlavor(pool) {
  if (!pool?.length) return "";
  return pool[Math.floor(Math.random() * pool.length)];
}

export function spinnerFrame(index = 0) {
  return SPINNER[index % SPINNER.length];
}

export function loadingEmbed(label, frame = 0) {
  return vortexEmbed({
    title: `${spinnerFrame(frame)} ${label}`,
    description: "_Hang tight — Vortality's spinning up._",
    color: VORTEX_PURPLE,
  });
}

export function latencyBar(ms, max = 500) {
  const slots = 10;
  const filled = Math.min(slots, Math.max(1, Math.round((ms / max) * slots)));
  const empty = slots - filled;
  const grade = ms < 100 ? "🟢" : ms < 250 ? "🟡" : "🔴";
  return `${grade} ${"█".repeat(filled)}${"░".repeat(empty)} \`${ms}ms\``;
}

export function v07StatusLine(status) {
  const map = {
    Online: "🟢 **Online** — cloud's humming",
    Degraded: "🟡 **Degraded** — partial outage",
    Unreachable: "🔴 **Unreachable** — API silent",
    Unknown: "⚪ **Unknown** — still probing",
  };
  return map[status] ?? map.Unknown;
}

export const ERROR_FLAVOR = [
  "The vortex glitched. Try again in a moment.",
  "Something snapped in the pipeline — give it another shot.",
  "That didn't land. The logs caught it; you can retry.",
  "Hiccup on our end. Worth another try.",
];

export const API_ERROR_FLAVOR = [
  "Couldn't reach the API — the wire might be cold. Try again shortly.",
  "API didn't answer. Vortex07 may be waking up.",
  "Upstream went quiet. Retry in a few seconds.",
];

export const MOD_TITLE_FLAVOR = {
  "User banned": ["🔨 Hammer dropped", "🔨 Ban logged — user removed"],
  "User kicked": ["👢 Booted from the server", "👢 Kick delivered"],
  "User timed out": ["⏳ Timeout applied", "⏳ Muted for now"],
  "Timeout removed": ["⏳ Timeout lifted", "⏳ User is back in"],
  "User unbanned": ["🔓 Unbanned", "🔓 Ban lifted — welcome back path open"],
  "Warning issued": ["⚠️ Warning on record", "⚠️ Strike logged"],
  "Warning removed": ["⚠️ Warning cleared", "⚠️ Strike removed"],
  "Warnings cleared": ["📋 Warning slate wiped", "📋 All warnings cleared"],
  "Channel locked": ["🔒 Channel sealed", "🔒 Chat locked down"],
  "Channel unlocked": ["🔓 Channel reopened", "🔓 Chat unlocked"],
  "Slowmode enabled": ["🐢 Slowmode engaged", "🐢 Pace slowed"],
  "Slowmode disabled": ["🐇 Slowmode lifted", "🐇 Full speed restored"],
  "Messages cleared": ["🧹 Messages swept", "🧹 Channel cleaned"],
  "Messages purged": ["🧹 Bulk purge complete", "🧹 Messages vaporized"],
};

export function flavorModTitle(plain) {
  const pool = MOD_TITLE_FLAVOR[plain];
  return pool ? pickFlavor(pool) : `🛡️ ${plain}`;
}

export const HELP_CATEGORIES = {
  game: { emoji: "🎮", label: "Games", blurb: "Browse playvortex.io with Vortex07 ratings" },
  economy: { emoji: "💜", label: "Economy", blurb: "Vertex Points, daily rewards & profile cosmetics" },
  vortex07: { emoji: "🌀", label: "Vortex07", blurb: "Player lookup & live community feeds" },
  utility: { emoji: "🔗", label: "Utility", blurb: "Link accounts, profiles & Discord tools" },
  moderation: { emoji: "🛡️", label: "Moderation", blurb: "Bans, timeouts, warnings & channel tools" },
  system: { emoji: "⚙️", label: "System", blurb: "Bot utilities & guides" },
  owner: { emoji: "👑", label: "Owner", blurb: "API control, broadcasts & admin" },
};

export const LOADING_LABELS = {
  owner: "👑 Owner channel opening",
  mod: "🛡️ Moderation desk active",
  default: "⚡ Warming the vortex",
};

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Cycle loading embed frames on a deferred interaction until work finishes.
 */
export async function runWithLoadingFrames(interaction, label, work, { intervalMs = 420 } = {}) {
  let frame = 0;
  let stopped = false;

  const ticker = (async () => {
    while (!stopped) {
      await interaction
        .editReply({ embeds: [loadingEmbed(label, frame)], content: null })
        .catch(() => {});
      frame += 1;
      await sleep(intervalMs);
    }
  })();

  try {
    const result = await work();
    stopped = true;
    await ticker.catch(() => {});
    return result;
  } catch (error) {
    stopped = true;
    await ticker.catch(() => {});
    throw error;
  }
}

/**
 * Step through copy frames then run final edit (for /ping-style reveals).
 */
export async function runRevealSequence(interaction, steps, finalPayload) {
  for (const step of steps) {
    await interaction.editReply(step).catch(() => {});
    await sleep(step.delayMs ?? 380);
  }
  return interaction.editReply(finalPayload);
}

export function buildPresenceActivities({ linkedSessions = 0, guildCount = 0 } = {}) {
  const activities = [
    { name: "Vortex07 · /help", type: ActivityType.Playing },
    { name: "playvortex.io", type: ActivityType.Watching },
    { name: `${linkedSessions} linked players`, type: ActivityType.Watching },
    { name: `${guildCount} servers`, type: ActivityType.Listening },
    { name: "/link → Sync now", type: ActivityType.Playing },
  ];

  return activities.filter((row) => {
    if (row.name.includes("0 linked")) return false;
    if (row.name.includes("0 servers")) return false;
    return true;
  });
}

export function startPresenceRotation(client, getStats, intervalMs = 42_000) {
  let index = 0;

  const tick = () => {
    const stats = getStats();
    const pool = buildPresenceActivities(stats);
    if (!pool.length) return;

    const activity = pool[index % pool.length];
    client.user?.setPresence({
      activities: [activity],
      status: "online",
    });
    index += 1;
  };

  tick();
  return setInterval(tick, intervalMs);
}

export const WELCOME_LINES = [
  "You made it in — the lobby's yours.",
  "Fresh spawn detected. Welcome to the vortex.",
  "Another player joins the grid. Glad you're here.",
  "Door's open. Don't be weird (or do — chat decides).",
];

export function buildWelcomeEmbed(member) {
  const hook = pickFlavor(WELCOME_LINES);
  return vortexEmbed({
    title: `${ICONS.welcome} Welcome, ${member.user.username}`,
    description: [
      `> ${hook}`,
      "",
      `Hey <@${member.user.id}> — you're in **Vortiety** now.`,
      "",
      "Hang in chat, skim the rules, and poke around.",
      "We're rebuilding — nothing to grind yet, just vibes.",
      "",
      `Home base: [playvortex.io](${LINKS.playvortex})`,
    ].join("\n"),
    thumbnail: { url: member.user.displayAvatarURL({ size: 256 }) },
  });
}
