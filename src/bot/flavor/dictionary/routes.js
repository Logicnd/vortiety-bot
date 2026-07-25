import { KNOWN_CHANNELS } from "../../lib/guild-snapshot.js";

/** Where to send people — channel key → id + aliases for voice templates. */
export const DIVERT_TARGETS = {
  help: {
    channelId: KNOWN_CHANNELS.help,
    label: "help",
    emoji: "🛠️",
  },
  suggestions: {
    channelId: KNOWN_CHANNELS.suggestions,
    label: "suggestions",
    emoji: "💡",
    isForum: true,
  },
  showcase: {
    channelId: KNOWN_CHANNELS.showcase,
    label: "showcase",
    emoji: "✨",
  },
  economy: {
    channelId: KNOWN_CHANNELS.economy,
    label: "economy",
    emoji: "💜",
  },
  commands: {
    channelId: KNOWN_CHANNELS.commands,
    label: "commands",
    emoji: "⌨️",
  },
  leaks: {
    channelId: KNOWN_CHANNELS.leaks,
    label: "leaks",
    emoji: "👀",
  },
  updates: {
    channelId: KNOWN_CHANNELS.updates,
    label: "updates",
    emoji: "📢",
  },
  "start-here": {
    channelId: KNOWN_CHANNELS["start-here"],
    label: "start-here",
    emoji: "📌",
  },
  rules: {
    channelId: KNOWN_CHANNELS.rules,
    label: "rules",
    emoji: "📜",
  },
  chat: {
    channelId: KNOWN_CHANNELS.chat,
    label: "chat",
    emoji: "💬",
  },
};

/** Intent → target when user is in the WRONG channel. */
export const DIVERT_ROUTES = [
  { lexiconId: "bug", target: "help", wrongChannels: ["chat", "economy", "commands", "showcase", "leaks"] },
  { lexiconId: "suggest", target: "suggestions", wrongChannels: ["chat", "help", "economy", "commands"] },
  { lexiconId: "showcase", target: "showcase", wrongChannels: ["chat", "help", "economy", "commands"] },
  { lexiconId: "leak", target: "leaks", wrongChannels: ["chat", "help", "economy", "commands", "showcase"] },
  { lexiconId: "updates", target: "updates", wrongChannels: ["chat", "help", "economy", "commands"] },
  { lexiconId: "rules", target: "start-here", wrongChannels: ["chat", "economy", "commands", "showcase"] },
  { lexiconId: "link", target: "commands", wrongChannels: ["chat", "help", "economy", "showcase", "leaks"] },
  { lexiconId: "install", target: "help", wrongChannels: ["chat", "economy", "commands"] },
  { lexiconId: "economy", target: "economy", wrongChannels: ["chat", "help", "commands", "showcase"] },
  { lexiconId: "rant", target: "chat", wrongChannels: ["commands", "help", "economy"] },
];

/** channel id → friendly name for reverse lookup */
export const CHANNEL_KEY_BY_ID = Object.fromEntries(
  Object.entries(KNOWN_CHANNELS).map(([k, v]) => [v, k]),
);

export function channelKeyFromId(id) {
  return CHANNEL_KEY_BY_ID[id] || null;
}

export function isWrongChannelForRoute(route, channelId) {
  const key = channelKeyFromId(channelId);
  if (!key) return false;
  if (route.wrongChannels.includes(key)) return true;
  return false;
}

export function channelMention(targetKey) {
  const t = DIVERT_TARGETS[targetKey];
  if (!t) return "";
  return `<#${t.channelId}>`;
}
