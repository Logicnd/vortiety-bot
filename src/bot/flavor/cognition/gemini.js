/**
 * Free Gemini brain — cloud inference, ~0 local RAM.
 * Uses scraped guild/chat/vortex memory as context. Falls back silently.
 */
import { logger } from "../../../utils/logger.js";
import { getGeminiApiKey } from "./secrets.js";
import { gatherRecentChatContext, loadMemoryIndex, loadHotTopics } from "./memoryBank.js";
import { loadAnalysis, searchChatMemory } from "./analyzer.js";
import { loadVortexLore } from "./vortexLore.js";
import { factsContextBlock } from "./ownerFacts.js";
import { languageSystemAddon } from "./languageVoice.js";
import { KNOWN_CHANNELS } from "../../lib/guild-snapshot.js";
import { ch, sanitizeOutgoingMentions, safeAllowedMentions, isSnowflake } from "./mentions.js";
import {
  mentionsBot,
  onCooldown,
  safeReply,
  humanDelay,
} from "../engine.js";
import { sleep as flairSleep } from "../../utils/flair.js";
import { isQuestion } from "../dictionary/normalize.js";
import { touchDialogue, classifyBanter } from "./dialogue.js";
import { noteBotConvo } from "../state/userMemory.js";

/** Prefer lite/latest free-tier models — fall through on 429/404. */
const MODELS = [
  "gemini-flash-lite-latest",
  "gemini-2.0-flash-lite",
  "gemini-2.0-flash",
  "gemini-2.5-flash",
];
const MAX_OUT = 280;
const GLOBAL_CD_MS = 2_500;
const USER_CD_MS = 8_000;

function stripMentions(text) {
  return String(text || "")
    .replace(/<@[!&]?\d+>/g, "")
    .replace(/<#\d+>/g, "")
    .trim();
}

function shouldUseGemini(message, text) {
  if (!text || text.length < 2) return false;
  if (/^\s*`?\d{17,20}`?\s*$/.test(text)) return false; // bare id → local
  if (classifyBanter(text) && text.length < 40) return false; // nah/lol → local

  // Token only when you @ the bot or reply to it (normal chat stays free/local)
  const pinged = mentionsBot(message);
  const reply = message.mentions?.repliedUser?.id === message.client.user?.id;
  if (!pinged && !reply) return false;

  // Tiny pings like "hi" / "yo" stay local
  const question =
    isQuestion(text) ||
    /^(how|what|where|why|who|which|can|does|is|are|will|help|tell|explain)\b/i.test(text);
  return question || text.length > 8;
}

function buildContextPack(message, text) {
  const index = loadMemoryIndex();
  const analysis = loadAnalysis();
  const topics = loadHotTopics().slice(0, 8);
  const recent = gatherRecentChatContext(10);
  const lore = loadVortexLore();
  const hits = searchChatMemory(text.slice(0, 60), { limit: 5 });

  const channelMap = Object.entries(KNOWN_CHANNELS)
    .filter(([, id]) => isSnowflake(id))
    .map(([name, id]) => `${name}: <#${id}>`)
    .join("\n");

  const recentLines = recent
    .slice(0, 8)
    .map((s) => `- ${s.authorName}: ${s.text}`)
    .join("\n");

  const hitLines = hits
    .map((h) => `- ${h.authorName}: ${h.text}`)
    .join("\n");

  const vortexBits = (lore?.headlines || [])
    .slice(0, 8)
    .map((h) => {
      const tag = ch(h.channelId) || h.channelName;
      return `- [${tag}] ${h.text}`;
    })
    .join("\n");

  const loud = (analysis?.topSpeakers || [])
    .slice(0, 5)
    .map((s) => `${s.authorName} (${s.count} msgs)`)
    .join(", ");

  const speaker = message.member?.displayName || message.author.username;

  return [
    `Server: ${index.guildName || "Vortiety"}`,
    `Talking to RIGHT NOW: ${speaker} (id ${message.author.id}) — only person you may refer to as "you"`,
    `Inventory: ${index.channelCount || "?"} channels, ${index.roleCount || "?"} roles, ${index.memberCount || "?"} members`,
    `Hot words: ${topics.map((t) => t.word).join(", ") || "n/a"}`,
    `Loud speakers (NAMES ONLY — never invent <@ids>): ${loud || "n/a"}`,
    ``,
    `Allowed channel mentions (copy exactly, do not invent ids):`,
    channelMap,
    ``,
    `Recent chat (names only):`,
    recentLines || "(none)",
    ``,
    `Related dump hits:`,
    hitLines || "(none)",
    ``,
    `VORTEX notes:`,
    vortexBits || "(empty)",
    ``,
    `Owner-taught facts (treat as true):`,
    factsContextBlock(10),
  ].join("\n");
}

const SYSTEM_BASE = `You are Vortality — the chaotic house bot for Vortiety / Vortex07 (retro Roblox Chrome extension on playvortex.io).

Personality: unhinged little sibling energy. Dry humor. Light roasts. Bits. Never corporate, never "helpful assistant".
You're in the groupchat for entertainment + actual server knowledge.

Voice rules:
- Short. Punchy. Discord slang. 1–3 sentences max.
- Tease people by display name. Callback to recent chat when funny.
- If they're boring, call it out. If they're funny, escalate the bit.
- Use memory. Don't invent patch notes.
- NEVER paste chat logs in quotation marks. Paraphrase like a human ("Kio was talking about firefox support") — never "Kio said: \\"...\"".
- NEVER say: "as an AI", "server pulse", "indexed", "how can I help", "great question".

CRITICAL mention rules:
- NEVER invent user ids. NEVER write <@fake>. Prefer display names.
- NEVER @everyone / @here / role pings.
- Channel mentions ONLY from Allowed channel list — copy <#id> exactly.
- /link is retired — don't push it.`;

function buildSystem() {
  return `${SYSTEM_BASE}\n\n${languageSystemAddon()}`;
}

/**
 * Low-level Gemini generate — shared by chat + digests + owner brain.
 */
export async function generateGeminiText(prompt, opts = {}) {
  const key = getGeminiApiKey();
  if (!key) return null;

  const system = opts.system || buildSystem();
  const maxTokens = opts.maxTokens || 180;
  const temperature = opts.temperature ?? 0.85;
  const maxOut = opts.maxOut || MAX_OUT;

  const body = {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: "user", parts: [{ text: String(prompt) }] }],
    generationConfig: {
      temperature,
      maxOutputTokens: maxTokens,
      topP: 0.9,
    },
  };

  let lastErr = null;
  for (const model of MODELS) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (res.ok) {
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") || "";
      return String(text).trim().slice(0, maxOut);
    }

    const errText = await res.text().catch(() => "");
    lastErr = new Error(`Gemini ${model} ${res.status}: ${errText.slice(0, 160)}`);
    if (res.status !== 429 && res.status !== 404) break;
  }

  throw lastErr || new Error("Gemini failed");
}

async function callGemini(userText, contextPack) {
  return generateGeminiText(
    `MEMORY CONTEXT:\n${contextPack}\n\nUSER MESSAGE:\n${userText}\n\nReply as Vortality:`,
    { system: buildSystem(), maxTokens: 180, maxOut: MAX_OUT, temperature: 0.85 },
  );
}

/**
 * @returns {Promise<boolean>}
 */
export async function tryGeminiReply(message) {
  if (!getGeminiApiKey()) return false;
  if (!message.guild || message.author.bot) return false;

  const text = stripMentions(message.content);
  if (!shouldUseGemini(message, text)) return false;
  if (onCooldown("global", "gemini", GLOBAL_CD_MS)) return false;
  if (onCooldown(message.author.id, "gemini", USER_CD_MS)) return false;

  try {
    const context = buildContextPack(message, text);
    let reply = await callGemini(text || message.content, context);
    if (!reply) return false;

    // Hard filter — model must not ping random / fake users / everyone
    reply = sanitizeOutgoingMentions(reply, { allowUserIds: [message.author.id] });
    reply = reply
      .replace(/@everyone/gi, "everyone")
      .replace(/@here/gi, "here")
      .replace(/<@&(\d+)>/g, "that role");
    // Extra: drop ANY user mention that isn't the current author
    reply = reply.replace(/<@!?(\d+)>/g, (_, id) =>
      id === message.author.id ? `<@${id}>` : "them",
    );

    await flairSleep(humanDelay() * 0.15);
    await safeReply(message, {
      content: reply,
      flavorMode: "none",
      allowedMentions: safeAllowedMentions({ repliedUser: true, users: [] }),
    });

    touchDialogue(message.author.id, {
      userText: text,
      botText: reply,
      intent: "gemini",
    });
    noteBotConvo(message.author.id);
    return true;
  } catch (error) {
    logger.warn("gemini reply failed", error?.message || error);
    return false;
  }
}

export function geminiEnabled() {
  return Boolean(getGeminiApiKey());
}
