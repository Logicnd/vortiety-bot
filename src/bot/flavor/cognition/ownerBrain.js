/**
 * Advanced owner/proxy NL brain — Gemini returns structured actions we execute.
 * Digests, remember facts, watchlist, deep search, replies.
 */
import { pickFlavor } from "../../utils/flair.js";
import { isMasterUser } from "../constants.js";
import { mentionsBot, onCooldown, safeReply, humanDelay } from "../engine.js";
import { sleep as flairSleep } from "../../utils/flair.js";
import { generateGeminiText, geminiEnabled } from "./gemini.js";
import { isElevatedUser, consumeProxyUse } from "./ownerProxy.js";
import { addFact, removeFact, listFacts, factsContextBlock } from "./ownerFacts.js";
import { addWatchTerm, removeWatchTerm, listWatchTerms } from "./watchlist.js";
import { buildChannelDigest, resolveChannelId } from "./digest.js";
import { searchChatMemory } from "./analyzer.js";
import { sanitizeOutgoingMentions, safeAllowedMentions, ch } from "./mentions.js";
import { forceGuildMindRefresh, getGuildMindStatus } from "./guildMind.js";
import { recallAsSpeech } from "./paraphrase.js";
import { logger } from "../../../utils/logger.js";

const ACTION_HINT =
  /\b(digest|summarize|recap|remember|forget|fact|watch|unwatch|search|find|what did|deep|analyze|intel|brief me|status report|guildmind|mind ?refresh|refresh (memory|mind|dumps?)|rescan|memory dump)\b/i;

function stripMentions(text) {
  return String(text || "")
    .replace(/<@[!&]?\d+>/g, "")
    .replace(/<#\d+>/g, "")
    .trim();
}

function shouldUseOwnerBrain(message, text) {
  if (!geminiEnabled()) return false;
  if (!isElevatedUser(message.author.id)) return false;

  const pinged = mentionsBot(message);
  const reply = message.mentions?.repliedUser?.id === message.client.user?.id;
  const owner = isMasterUser(message.author.id);

  // Owners can trigger without @ if it looks like an advanced command
  if (owner && ACTION_HINT.test(text)) return true;
  if ((pinged || reply) && (ACTION_HINT.test(text) || text.length > 18)) return true;
  return false;
}

function parseActionJson(raw) {
  if (!raw) return null;
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = fenced ? fenced[1] : raw;
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(body.slice(start, end + 1));
  } catch {
    return null;
  }
}

async function planAction(message, text) {
  const facts = factsContextBlock(8);
  const watches = listWatchTerms()
    .map((t) => t.term)
    .join(", ");

  const prompt = `You are the control planner for Vortality (Discord bot). The speaker is an OWNER or PROXY with elevated rights.

Return ONLY JSON (no markdown) with this shape:
{"action":"digest"|"remember"|"forget"|"watch_add"|"watch_remove"|"watch_list"|"search"|"facts_list"|"mind_refresh"|"reply","args":{},"ack":"short casual confirm"}

Actions:
- digest: args.channel = channel name or id (chat, help, commands, devlog, …)
- remember: args.fact = fact to store forever
- forget: args.query = text/id to remove from facts
- watch_add: args.term = keyword to alert owners on
- watch_remove: args.term = keyword to remove
- watch_list: no args
- search: args.query = search chat dumps
- facts_list: no args
- mind_refresh: rescan guild + chat memory (guildmind)
- reply: args.text = normal answer (when no tool needed)

Speaker: ${message.member?.displayName || message.author.username} (${message.author.id})
Known facts:\n${facts}
Active watches: ${watches || "(none)"}

USER REQUEST: ${text}`;

  const raw = await generateGeminiText(prompt, {
    system: "Output valid JSON only. No prose outside JSON.",
    maxTokens: 220,
    maxOut: 600,
    temperature: 0.2,
  });

  return parseActionJson(raw);
}

async function executeAction(message, plan) {
  const action = String(plan?.action || "reply").toLowerCase();
  const args = plan?.args || {};
  const ack = plan?.ack || null;

  switch (action) {
    case "digest": {
      const id = resolveChannelId(args.channel || args.channelId || "chat", message.guild);
      if (!id) {
        return { text: `don't know channel "${args.channel || "?"}" — try chat / help / commands / devlog` };
      }
      const dig = await buildChannelDigest(id, { ai: true });
      return { text: dig.text, consume: dig.ok };
    }

    case "remember": {
      if (!isMasterUser(message.author.id)) {
        return { text: "only real owners can teach me lasting facts (proxy can't)" };
      }
      const fact = addFact(args.fact || args.text, {
        by: message.author.id,
        byName: message.member?.displayName || message.author.username,
      });
      if (!fact) return { text: "need a fact to remember" };
      return { text: ack || `locked in: "${fact.text.slice(0, 120)}"`, consume: false };
    }

    case "forget": {
      if (!isMasterUser(message.author.id)) {
        return { text: "only owners can erase facts" };
      }
      const n = removeFact(args.query || args.fact || "");
      return { text: n ? `forgot ${n} fact(s)` : "nothing matched to forget", consume: false };
    }

    case "facts_list": {
      const facts = listFacts().slice(0, 12);
      if (!facts.length) return { text: "no owner facts stored yet — say `remember …`" };
      return {
        text: `**facts**\n${facts.map((f, i) => `${i + 1}. ${f.text}`).join("\n")}`.slice(0, 1800),
        consume: false,
      };
    }

    case "watch_add": {
      if (!isMasterUser(message.author.id)) {
        return { text: "only owners set watches" };
      }
      const res = addWatchTerm(args.term || args.keyword, message.author.id);
      if (!res) return { text: "need a term (3+ chars)" };
      if (res.exists) return { text: `already watching **${res.term}**` };
      return { text: ack || `watching **${res.term}** — I'll DM owners on hits`, consume: false };
    }

    case "watch_remove": {
      if (!isMasterUser(message.author.id)) {
        return { text: "only owners clear watches" };
      }
      const n = removeWatchTerm(args.term || args.keyword || "");
      return { text: n ? `stopped watching that` : "wasn't watching that", consume: false };
    }

    case "watch_list": {
      const terms = listWatchTerms();
      if (!terms.length) return { text: "watchlist empty — `watch scam` to add" };
      return {
        text: `**watching:** ${terms.map((t) => t.term).join(", ")}`,
        consume: false,
      };
    }

    case "search": {
      const q = args.query || args.q || "";
      const hits = searchChatMemory(q, { limit: 5 });
      if (!hits.length) return { text: `nothing in dumps for ${String(q).slice(0, 40)}` };
      const lines = hits.map((h, i) => {
        const where = ch(h.channelId) || h.channelName;
        return `${i + 1}. ${recallAsSpeech(h.authorName, h.text, where)}`;
      });
      return { text: `**search** ${String(q).slice(0, 40)}\n${lines.join("\n")}`.slice(0, 1800), consume: true };
    }

    case "mind_refresh":
    case "guildmind":
    case "refresh": {
      if (!isMasterUser(message.author.id)) {
        return { text: "only owners can force a mind refresh" };
      }
      const result = await forceGuildMindRefresh(message.client, { messagesPerChannel: 120 });
      if (!result.ok) {
        return { text: `mind refresh failed: \`${result.reason || "unknown"}\``, consume: false };
      }
      const st = getGuildMindStatus();
      return {
        text: pickFlavor([
          `mind refreshed — **${result.dumps}** dumps · live buffer ${st.liveBuffer}`,
          `memory dump done. **${result.dumps}** channels scraped`,
          `guild mind hot again · ${result.dumps} dumps`,
        ]),
        consume: false,
      };
    }

    case "reply":
    default: {
      let text = args.text || ack || pickFlavor(["hmm", "say that again with digest / remember / watch / search"]);
      text = sanitizeOutgoingMentions(text, { allowUserIds: [message.author.id] });
      return { text: String(text).slice(0, 1800), consume: true };
    }
  }
}

/**
 * @returns {Promise<boolean>}
 */
export async function tryOwnerBrain(message) {
  if (!message.guild || message.author.bot) return false;
  const text = stripMentions(message.content);
  if (!shouldUseOwnerBrain(message, text)) return false;
  if (onCooldown(message.author.id, "owner-brain", 6_000)) return false;

  try {
    await flairSleep(humanDelay() * 0.1);
    // lightweight typing feel
    await message.channel.sendTyping().catch(() => null);

    let plan = await planAction(message, text);
    if (!plan?.action) {
      // heuristic fallbacks without AI
      if (/\b(guildmind|mind ?refresh|refresh (memory|mind|dumps?)|rescan|memory dump)\b/i.test(text)) {
        plan = { action: "mind_refresh", args: {} };
      } else if (/\bdigest|summarize|recap\b/i.test(text)) {
        const m = text.match(/\b(?:digest|summarize|recap)\s+(?:of\s+|the\s+)?([#\w-]+)/i);
        plan = { action: "digest", args: { channel: m?.[1] || "chat" } };
      } else if (/\bremember\b/i.test(text)) {
        plan = {
          action: "remember",
          args: { fact: text.replace(/^.*?remember\s+/i, "").trim() },
        };
      } else if (/\bwatch\b/i.test(text) && !/\bwatchlist\b/i.test(text)) {
        plan = {
          action: "watch_add",
          args: { term: text.replace(/^.*?watch\s+/i, "").trim().split(/\s+/)[0] },
        };
      } else {
        return false; // let normal gemini chat handle
      }
    }

    // Don't steal plain chat that planned as vague reply without action hint
    if (plan.action === "reply" && !ACTION_HINT.test(text) && !isMasterUser(message.author.id)) {
      return false;
    }

    const result = await executeAction(message, plan);
    if (!result?.text) return false;

    await safeReply(message, {
      content: result.text,
      flavorMode: "none",
      allowedMentions: safeAllowedMentions({ repliedUser: true, users: [] }),
    });

    if (result.consume && !isMasterUser(message.author.id)) {
      consumeProxyUse(message.author.id);
    }
    return true;
  } catch (error) {
    logger.warn("ownerBrain failed", error?.message || error);
    return false;
  }
}
