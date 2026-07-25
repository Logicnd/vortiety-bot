import { KNOWN_CHANNELS } from "../../lib/guild-snapshot.js";
import config from "../../../config.js";

const CMD = `<#${KNOWN_CHANNELS.commands}>`;
const HELP = `<#${KNOWN_CHANNELS.help}>`;
const ECON = `<#${KNOWN_CHANNELS.economy}>`;
const SHOW = `<#${KNOWN_CHANNELS.showcase}>`;
const SUGG = `<#${KNOWN_CHANNELS.suggestions}>`;
const LEAK = `<#${KNOWN_CHANNELS.leaks}>`;
const UPD = `<#${KNOWN_CHANNELS.updates}>`;
const START = `<#${KNOWN_CHANNELS["start-here"]}>`;

/** Verified facts — content must stay accurate; voice wrappers can vary. */
export const FACTS = {
  // Auth/link pitch retired — point people at extension settings / economy only if asked.
  link: [
    `account linking via **/link** is retired. VP is Discord-native now — \`/economy daily\` needs no link`,
    `no more discord session codes. for VP in the extension: \`/economy bind\` then paste the code on the VP chip`,
    `skip the old /link flow — it's scrapped. need install help → ${HELP}`,
  ],
  economy: [
    `**/economy daily** anywhere slash works — Discord wallet, no link needed. weekly = \`/economy weekly\``,
    `VP is the extension economy currency. daily claim, guestbook signs, shop in-extension. grind channel: ${ECON}`,
    `/economy daily for VP. shop + themes live in the Vortex07 extension on playvortex.io`,
  ],
  midnight: [
    `midnight theme costs **1200 VP** in the extension shop — roughly a week of dailies if you're consistent`,
    `1200 VP for midnight theme. /economy daily + guestbook VP adds up — it's a grind by design`,
  ],
  legend: [
    `legend profile frame is **1200 VP** same tier as midnight theme — extension shop, not discord`,
    `legend frame = 1200 VP. earn via /economy daily, guestbook, etc. buy in Vortex07 shop`,
  ],
  guestbook: [
    `sign someone's **guestbook** on their playvortex profile — you earn VP for it (extension feature)`,
    `guestbook VP is real: visit profiles on playvortex.io with Vortex07, leave a nice guestbook entry, get paid`,
  ],
  install: [
    `Vortex07 is a **Chrome extension** for playvortex.io — install from chrome web store / extension package, enable on playvortex.io`,
    `chrome only rn. install extension → open playvortex.io → settings gear for themes + session. bugs → ${HELP}`,
  ],
  bug: [
    `bug reports go ${HELP} — say what page, what theme, repro steps, screenshot if you can. owners aren't your ticket queue`,
    `${HELP}: what broke, where, steps to reproduce. extension version helps. I'll roast you in chat but devs read help`,
  ],
  suggest: [
    `feature ideas → ${SUGG} forum thread. be specific, screenshots for UI stuff. forum > random chat`,
    `post suggestions in ${SUGG} — one thread per idea, details matter. chat rants don't become features`,
  ],
  showcase: [
    `profile screenshots / flex → ${SHOW}. that's literally the showcase channel`,
    `${SHOW} for profile layouts, theme flex, midnight/legend showoffs`,
  ],
  leak: [
    `leaks & spoilers → ${LEAK}. keep datamine talk there`,
  ],
  updates: [
    `patch notes & announcements → ${UPD}. "when update" answer is usually there first`,
  ],
  rules: [
    `server map + rules → ${START}. read before pinging owners tbh`,
  ],
  whatIsVortex: [
    `**Vortex07** = chrome extension that makes playvortex.io look/feel like 2007 roblox (retro UI, VP economy, profiles, guestbook, etc.)`,
    `playvortex.io + Vortex07 extension = retro roblox vibes. discord for community + this bot's brain`,
  ],
  whatIsVortality: [
    `I'm **Vortality** — Vortex07's discord brain. I scan roles, channels, members, scrape chat into temp memory, and actually use it`,
    `Vortality = this bot (server mind + bodyguard). Vortex07 = the extension. playvortex.io = the site. ask me about IDs or what's going on in chat`,
  ],
  whoMade: [
    `owners/masters built Vortex07 + this server. I'm staff muscle + memory in chat — they're the builders`,
    `two owners, one bot, zero free robux. admins are staff below owners. use ${HELP} / me before pinging owners`,
  ],
  adminHierarchy: [
    `hierarchy: **owners/masters** → **admins** (staff) → members. admins can ping owners. members get bodyguard energy`,
    `owners top. admins below them (mod team). regular members don't @ owners for support — use /help, ${HELP}, or me`,
  ],
  scam: [
    `free robux/nitro generators are **always scams**. only free VP here is /economy daily when that module is live — and that's work`,
    `no such thing as free robux links. don't click. real economy = /economy daily + extension shop on this stack`,
  ],
  linkedRole: [
    `the old discord **/link** role flow is retired. extension session is separate from chat`,
  ],
  playvortex: [
    `**playvortex.io** — roblox-style site. install Vortex07 extension in chrome for the full retro experience`,
  ],
};

/** Intent id → fact keys to pick from */
export const INTENT_FACTS = {
  link: ["link"],
  economy: ["economy"],
  install: ["install"],
  bug: ["bug"],
  suggest: ["suggest"],
  showcase: ["showcase"],
  leak: ["leak"],
  updates: ["updates"],
  rules: ["rules"],
  scam: ["scam"],
  phish: ["scam"],
  extension: ["whatIsVortex"],
  v07: ["whatIsVortex"],
  who: ["whoMade"],
  guestbook: ["guestbook"],
  theme: ["midnight", "legend"],
  // botPing intentionally omitted — cognitive brain handles identity / greetings
};

export function channelHints() {
  return { CMD, HELP, ECON, SHOW, SUGG, LEAK, UPD, START };
}

export function vortexUrl() {
  return config.vortexUrl || "https://playvortex.io";
}
