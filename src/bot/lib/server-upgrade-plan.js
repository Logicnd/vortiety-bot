/**
 * Edit-only upgrade plan — styles existing roles/channels by ID.
 * NO create · NO delete · NO rename · NO archive · VORTEX category frozen.
 */

import { KNOWN_CHANNELS, KNOWN_ROLES } from "./guild-snapshot.js";

export const UPGRADE_STEP_DELAY_MS = 1400;
export const UPGRADE_MIN_DURATION_MS = 0;

export const UPGRADE_PHASES = [
  "Preflight · live scan + frozen zone lock",
  "Roles · colours + hoist (existing only)",
  "Booster role · colour polish",
  "Role stack · reorder (non-managed)",
  "Channels · topic + slowmode touch-ups (non-frozen)",
  "Optional · refresh pins (non-frozen)",
  "Rescan · write guild-inventory.json",
];

/**
 * Style patches for roles that already exist — matched by role ID.
 * Missing roles are skipped (never created).
 */
export const ROLE_STYLE_BY_ID = {
  [KNOWN_ROLES.owner]: { color: 0xf5cd2f, hoist: true, mentionable: true },
  [KNOWN_ROLES.admin]: { color: 0xe74c3c, hoist: true },
  [KNOWN_ROLES.dev]: { color: 0x4a9e8c, hoist: true },
  [KNOWN_ROLES.moderator]: { color: 0x3498db, hoist: true },
  [KNOWN_ROLES.bot]: { color: 0x72767d, hoist: false },
  [KNOWN_ROLES.linked]: { color: 0x6e5cb0, hoist: false },
  [KNOWN_ROLES.member]: { color: 0x99aab5, hoist: false },
  // Vortality integration role — managed; colour usually locked
  [KNOWN_ROLES.vortality]: { color: 0x5c4a9e, hoist: false },
};

export const BOOSTER_STYLE = { color: 0xeb459e, hoist: true };

/** Role order top → bottom (role IDs). Bot skips managed/unmovable. */
export const ROLE_ORDER_IDS = [
  KNOWN_ROLES.owner,
  KNOWN_ROLES.admin,
  KNOWN_ROLES.dev,
  KNOWN_ROLES.moderator,
  KNOWN_ROLES.bot,
  KNOWN_ROLES.linked,
  KNOWN_ROLES.vortality,
  KNOWN_ROLES.member,
];

/**
 * Light channel edits — ID keyed. Never changes name or parent.
 * Perms intentionally omitted (already correct on server).
 */
export const CHANNEL_TOUCH_BY_ID = {
  [KNOWN_CHANNELS["start-here"]]: {
    topic: "New here? Read the pin · install Vortex07 · run /link",
    pin: "startHere",
  },
  [KNOWN_CHANNELS.rules]: { pin: "rules" },
  [KNOWN_CHANNELS.commands]: { topic: "Vortality slash commands ONLY", slowmode: 3, pin: "commands" },
  [KNOWN_CHANNELS.economy]: { topic: "Vertex Points · balances · shop talk", pin: "economy" },
  [KNOWN_CHANNELS.help]: { topic: "Install · /link · /economy support", pin: "help" },
  [KNOWN_CHANNELS.showcase]: {
    topic: "Flex your Vortex07 profile · VP cosmetics · screenshots",
    pin: "showcase",
  },
  [KNOWN_CHANNELS.leaks]: {
    topic: "Booster + Dev previews — do not repost outside Vortiety",
    pin: "leaks",
  },
  [KNOWN_CHANNELS.updates]: { topic: "Vortex07 extension changelog" },
  [KNOWN_CHANNELS["announcements-start"]]: { pin: "boosterCta" },
  [KNOWN_CHANNELS.chat]: { topic: "General Vortiety chat" },
  [KNOWN_CHANNELS.suggestions]: { topic: "Feature requests — be specific" },
  [KNOWN_CHANNELS["mod-log"]]: { topic: "Moderation audit trail" },
  [KNOWN_CHANNELS["bot-debug"]]: { topic: "Vortality bot debug output" },
};

export const PIN_MESSAGES = {
  startHere: `\`\`\`fix
╔══════════════════════════════════════╗
║  VORTIETY · VORTEX07 · VORTALITY     ║
╚══════════════════════════════════════╝
\`\`\`
Welcome to **Vortiety**.

**▸ Vortex07** — Chrome extension (2007 UI, rep, guestbook, VP shop)
**▸ Vortality** — Discord bot (\`/link\`, \`/economy\`)
**▸ VP** — Vertex Points cosmetics

\`\`\`css
[ GET STARTED ]
\`\`\`
**1.** Install Vortex07 → **・updates** / **・announcements**
**2.** Log into playvortex.io
**3.** \`/link\` in **・commands**
**4.** \`/economy daily\` every day
**5.** Flex in **・showcase**`,

  rules: `\`\`\`diff
- BREAK RULES = WARN → MUTE → BAN
\`\`\`
**1.** Respect everyone
**2.** No spam — **・commands** is bot-only
**3.** Never share session tokens or /link codes
**4.** Ideas → **・suggestions** forum
**5.** **・leaks** is booster-gated — no reposts
**6.** Staff word is final`,

  commands: `\`\`\`css
[ VORTALITY TERMINAL ]
\`\`\`
\`/link\` · \`/economy daily\` · \`/economy weekly\`
\`/economy wallet\` · \`/economy shop\` · \`/economy buy\` · \`/economy equip\`
\`/profile\` · \`/player\` · \`/help\` · \`/extension\``,

  economy: `\`\`\`fix
VERTEX POINTS (VP)
\`\`\`
Earn via dailies, weekly, /link (50 VP once), and playvortex activity.
Spend on title tags, badges, and profile frames.
\`/economy shop\` for the catalog.`,

  help: `\`\`\`ini
[ SUPPORT ]
\`\`\`
Extension issues → reload extension + hard refresh playvortex
/link issues → new code from \`/link\` while signed in
VP issues → \`/economy wallet\``,

  showcase: `\`\`\`css
[ SHOWCASE ]
\`\`\`
Post linked profiles, VP loadouts, before/after shots.
Include username when you can.`,

  leaks: `\`\`\`fix
▌ EARLY ACCESS · BOOSTER + DEV ▐
\`\`\`
Pre-release previews. Do not repost outside Vortiety.`,

  boosterCta: `\`\`\`css
[ BOOST VORTIETY ]
\`\`\`
▸ **・leaks** early access
▸ Pink **Server Booster** role
▸ Banner + emoji slots at tier 2
▸ Coming: Booster profile badge + VP weekly bonus`,
};

export const UPDATES_CHANNEL_ID = KNOWN_CHANNELS.updates;
