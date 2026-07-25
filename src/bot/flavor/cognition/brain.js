/**
 * Advanced cognitive router — multi-turn dialogue, deep dump search,
 * rich entity briefs, situation awareness. Heuristic (no LLM), but grounded.
 */
import { pickFlavor } from "../../utils/flair.js";
import { isQuestion } from "../dictionary/normalize.js";
import { getUserDossier } from "../state/flavorMemory.js";
import { noteBotConvo } from "../state/userMemory.js";
import { weaveMemoryReply } from "../memory/cookery.js";
import {
  onCooldown,
  safeReply,
  humanDelay,
  mentionsBot,
  hourBucket,
  pickLine,
} from "../engine.js";
import { sleep as flairSleep } from "../../utils/flair.js";
import { GREET } from "../voice/greet.js";
import { loadMemoryIndex, loadHotTopics, gatherRecentChatContext } from "./memoryBank.js";
import {
  getChannelBrief,
  getSpeakerProfile,
  membersWithRole,
  searchChatMemory,
  serverSituationBrief,
  loadAnalysis,
  rebuildAnalysisIndex,
} from "./analyzer.js";
import { classifyBanter, isActiveDialogue, touchDialogue, getDialogue } from "./dialogue.js";
import { answerAboutVortex, hasVortexLore } from "./vortexLore.js";
import { recallAsSpeech, recentAsSpeech, topicFromSnippet, humanizeSnippet } from "./paraphrase.js";
import {
  ch,
  user,
  role,
  userLabel,
  prettyName,
  sanitizeOutgoingMentions,
  safeAllowedMentions,
} from "./mentions.js";
import { KNOWN_CHANNELS } from "../../lib/guild-snapshot.js";
import { geminiEnabled } from "./gemini.js";

function stripMentions(text) {
  return String(text || "")
    .replace(/<@[!&]?\d+>/g, "")
    .replace(/<#\d+>/g, "")
    .trim();
}

function extractSnowflake(text) {
  const m = String(text || "").match(/\b(\d{17,20})\b/);
  return m?.[1] || null;
}

function replyToBot(message) {
  return message.mentions?.repliedUser?.id === message.client.user?.id;
}

async function speak(message, line, { intent = null, entity = null, flavorMode = "none", cdKey = null, cdMs = 12_000 } = {}) {
  if (!line) return false;
  if (cdKey && onCooldown(message.author.id, cdKey, cdMs)) return false;

  const name = message.member?.displayName || message.author.username;
  const woven = weaveMemoryReply(message.author.id, name, line).slice(0, 2000);

  const clean = sanitizeOutgoingMentions(woven, {
    allowUserIds: [message.author.id],
  });

  await flairSleep(humanDelay() * 0.18);
  await safeReply(message, {
    content: clean,
    flavorMode,
    allowedMentions: safeAllowedMentions({ repliedUser: true, users: [] }),
  });

  touchDialogue(message.author.id, {
    userText: stripMentions(message.content),
    botText: woven,
    intent,
    entity,
  });
  noteBotConvo(message.author.id);
  return true;
}

/* ─── formatters ─────────────────────────────────────────── */

function formatChannelBrief(brief, { bareId = false } = {}) {
  const c = brief.channel;
  const mention = ch(c.id) || `#${prettyName(c.name)}`;
  const parentName = brief.parent?.name ? prettyName(brief.parent.name) : null;
  const sample = brief.samples?.[0];

  // Bare snowflake paste → short human answer, just mention the channel
  if (bareId) {
    if (parentName) {
      return pickFlavor([
        `that's ${mention} under **${parentName}**`,
        `${mention} — ${parentName} category`,
        mention,
      ]);
    }
    return pickFlavor([`that's ${mention}`, mention, `${mention} yeah`]);
  }

  const bits = [pickFlavor([`that's ${mention}`, `${mention}`, `you're looking at ${mention}`])];
  if (parentName) bits.push(`under **${parentName}**`);
  if (c.topic) bits.push(topicFromSnippet(c.topic) || "has a topic");
  if (sample?.text) {
    bits.push(recallAsSpeech(sample.authorName, sample.text));
  }
  return bits.join(" — ");
}

function formatMemberBrief(profile) {
  const m = profile.member;
  const who = userLabel(m.id, m.displayName || m.username);
  const roleBits = (profile.member.roles || [])
    .slice(0, 5)
    .map((id) => role(id))
    .filter(Boolean)
    .join(" ");
  const sample = profile.samples?.[0] || profile.recentHits?.[0]?.text;
  const vol = profile.speaker
    ? pickFlavor([`chatty (${profile.speaker.count})`, `been around`])
    : "pretty quiet";

  const lastBit = sample
    ? `. last vibes: ${topicFromSnippet(typeof sample === "string" ? sample : sample.text || sample)}`
    : "";
  return pickFlavor([
    `${who} — ${roleBits || "no spicy roles"}. ${vol}${lastBit}`,
    `that's ${who}. ${vol}`,
  ]);
}

function formatRoleBrief(pack) {
  const { role: r, holders } = pack;
  const mention = role(r.id) || `**${r.name}**`;
  const humans = holders.filter((h) => !h.bot);
  // Names only — never mass-ping role holders
  const names = humans
    .slice(0, 8)
    .map((h) => h.name || h.username)
    .filter(Boolean)
    .join(", ");
  if (!humans.length) return `${mention} exists but nobody's on it rn`;
  return pickFlavor([
    `${mention} — ${humans.length} people: ${names}${humans.length > 8 ? "…" : ""}`,
    `${names}${humans.length > 8 ? "…" : ""} got ${mention}`,
  ]);
}

function formatSituation() {
  const sit = serverSituationBrief();
  const loud = sit.topSpeakers[0];
  const topic = sit.topics[0]?.word;
  const busy = sit.busyChannels[0];
  const recent = sit.recent[0];

  if (hasVortexLore() && Math.random() < 0.55) {
    return answerAboutVortex("vortex updates progress");
  }

  const parts = [];
  if (loud) {
    const who = loud.authorName || userLabel(loud.authorId, "someone");
    parts.push(
      pickFlavor([
        `**${who}**'s been talking the most`,
        `**${who}** kinda carrying chat`,
      ]),
    );
  }
  if (topic) {
    parts.push(pickFlavor([`people keep saying ${topic}`, `lot of ${topic} talk`]));
  }
  if (busy?.channelId) {
    const busyCh = ch(busy.channelId) || `#${prettyName(busy.channelName)}`;
    parts.push(`${busyCh}'s the busy one`);
  }
  if (recent) {
    parts.push(recentAsSpeech(recent.authorName, recent.text));
  }
  if (!parts.length) return "not much happening — chat's been sleepy";
  return parts.slice(0, 3).join(". ") + ".";
}

function formatSearchHits(hits, query) {
  const q = humanizeSnippet(query, { max: 36 }) || "that";
  if (!hits.length) {
    return pickFlavor([
      `didn't catch anyone on ${q}`,
      `nothing on ${q} in what I've read`,
    ]);
  }
  const h = hits[0];
  const where = ch(h.channelId) || `#${prettyName(h.channelName)}`;
  const main = recallAsSpeech(h.authorName, h.text, where);
  const more = hits[1] ? ` ${recallAsSpeech(hits[1].authorName, hits[1].text)}` : "";
  return pickFlavor([main + more, `yeah — ${main}`]);
}

/** Resolve "where's help" / "devlog channel" style asks into mentions. */
function resolveNamedChannel(text) {
  const t = String(text || "").toLowerCase();
  const map = [
    [/devlog/, KNOWN_CHANNELS["devlog-vortex"]],
    [/progress/, KNOWN_CHANNELS["progress-vortex"]],
    [/announcements?-vortex|vortex announce/, KNOWN_CHANNELS["announcements-vortex"]],
    [/\bannounce/, KNOWN_CHANNELS.updates],
    [/\bhelp\b/, KNOWN_CHANNELS.help],
    [/commands?/, KNOWN_CHANNELS.commands],
    [/showcase|flex/, KNOWN_CHANNELS.showcase],
    [/econom|daily|vp shop/, KNOWN_CHANNELS.economy],
    [/suggest/, KNOWN_CHANNELS.suggestions],
    [/\brules?\b/, KNOWN_CHANNELS.rules],
    [/start.?here|getting started/, KNOWN_CHANNELS["start-here"]],
    [/\bleaks?\b/, KNOWN_CHANNELS.leaks],
    [/\bupdates?\b/, KNOWN_CHANNELS.updates],
    [/\bchat\b|general/, KNOWN_CHANNELS.chat],
  ];
  for (const [re, id] of map) {
    if (re.test(t) && id) return id;
  }
  return null;
}

/* ─── intent detection ───────────────────────────────────── */

function detectIntent(text, message) {
  const t = text.toLowerCase();
  const snow = extractSnowflake(text);
  const pinged = mentionsBot(message);
  const reply = replyToBot(message);
  const active = isActiveDialogue(message.author.id);
  const banter = classifyBanter(text);
  const question =
    isQuestion(text) ||
    /^(how|what|where|why|who|which|can|does|is|are|will|help|find|search|show|tell)\b/i.test(text);

  if ((pinged || reply || active) && banter && text.length < 80 && !snow) {
    return { type: "banter", banter, question };
  }

  if (/\b(who are you|what are you|what is vortality|what's vortality|introduce yourself)\b/i.test(t)) {
    return { type: "identity" };
  }

  // Vortex project / VORTEX category lore — natural answers from ·devlog ·progress ·announcements
  if (
    /\b(vortex|v07|vortex07|devlog|what.?s (new|up) with|when (is )?(the )?update|shipping|wip)\b/i.test(t) &&
    (pinged || reply || active || question || /\bwhat do you know\b/i.test(t))
  ) {
    return { type: "vortex", query: text };
  }

  if (
    /\b(what'?s going on|how'?s (the )?chat|what do you know|anything (new|happening))\b/i.test(t) ||
    /\b(who'?s|who is|who has been).{0,24}(talking|active|loud|chattiest)\b/i.test(t) ||
    /\b(talking the most|most (active|messages)|loudest)\b/i.test(t)
  ) {
    if (/\bvortex\b/i.test(t) && /\bwhat do you know\b/i.test(t)) {
      return { type: "vortex", query: text };
    }
    if (pinged || reply || active || question) return { type: "situation" };
  }

  if (
    /\b(find|search|look ?up|who said|anyone (say|said|mention)|messages? about|chat about)\b/i.test(t) ||
    (/\b(said|mentioned|talking about)\b/i.test(t) && question)
  ) {
    const q = text
      .replace(/^(hey|yo|bot|vortality)\s+/i, "")
      .replace(/\b(find|search|look ?up|who said|anyone (say|said|mention)|messages? about|chat about|what did .+ say about)\b/gi, " ")
      .replace(/[?!.]+$/g, "")
      .trim();
    return { type: "search", query: q || text };
  }

  if (/\b(who (has|holds|got)|members? (with|in)|list .+ role)\b/i.test(t) || /\brole\b.+\bwho\b/i.test(t)) {
    const q = text
      .replace(/\b(who (has|holds|got)|members? (with|in)|list|the|role)\b/gi, " ")
      .replace(/[?!.]+$/g, "")
      .trim();
    return { type: "roleMembers", query: q || text };
  }

  if (
    /\b(who is|who's|whos|profile|tell me about)\b/i.test(t) ||
    (snow && /\b(who|user|member|person)\b/i.test(t))
  ) {
    const q = text
      .replace(/\b(who is|who's|whos|profile|tell me about|user|member|person)\b/gi, " ")
      .replace(/[?!.]+$/g, "")
      .trim();
    return { type: "member", query: q || snow || text };
  }

  // Bare snowflake alone = channel/role/member lookup
  if (snow && /^\s*`?\d{17,20}`?\s*$/.test(text)) {
    return { type: "entity", query: text, snow, bareId: true };
  }

  if (
    snow ||
    /\b(what('?s| is)? this (channel|role|id)|which channel|channel id|role id)\b/i.test(t) ||
    (/\bchannel\b/i.test(t) && question)
  ) {
    if (snow || /\b(channel|role|category|id)\b/i.test(t)) {
      return { type: "entity", query: text, snow, bareId: Boolean(snow && text.length < 40) };
    }
  }

  // "where's the help channel" etc.
  if (
    (question || pinged) &&
    resolveNamedChannel(text) &&
    /\b(where|which|what|channel|post|go)\b/i.test(t)
  ) {
    return { type: "namedChannel", query: text };
  }

  if (/\bhow many (channels|roles|members|people)\b/i.test(t)) {
    return { type: "counts", query: t };
  }

  if (
    (pinged || reply || active) &&
    (question || text.length > 12) &&
    !/^(hi|hey|hello|yo|sup|gm|gn)$/i.test(t)
  ) {
    return { type: "open", question };
  }

  if (
    pinged ||
    reply ||
    /^(hi|hey|hello|yo|sup|wsg|gm|gn|morning|evening|hiya|hola|welcome|\.)$/i.test(t) ||
    (t.length <= 18 && /^(hi|hey|hello|yo|sup|gm|gn)\b/i.test(t))
  ) {
    return { type: "social" };
  }

  return null;
}

/* ─── handlers ───────────────────────────────────────────── */

function banterLine(kind, name, dialogue) {
  const last = dialogue?.lastBotLine?.slice(0, 40);
  const map = {
    deny: [
      `fair ${name}. dump says otherwise but I'll allow it`,
      `nah to my nah. noted`,
      last ? `ok rewriting "${last}" out of the minutes` : `alright ${name} you win this round`,
    ],
    agree: [`facts ${name}`, `yeah`, `bet`],
    laugh: [`lol`, `heh`, `ok that got me`],
    praise: [
      `appreciate it ${name}. the dumps do most of the work`,
      `clever clogs right back. memory bank paid off`,
      `thanks — ask me something spicier next`,
    ],
    roast: [
      `valid. still got your chat history tho`,
      `mid take. my index is fine`,
      `hurtful. accurate maybe. moving on`,
    ],
    clarify: [
      dialogue?.lastEntity
        ? `that last one — ${ch(dialogue.lastEntity) || dialogue.lastEntity}`
        : `drop a channel name, an id, or just ask what's up`,
      `narrow it a bit`,
    ],
    tease: [
      `always sure`,
      `yeah I did`,
      `ids don't lie`,
    ],
  };
  return pickFlavor(map[kind] || map.agree);
}

function socialLine(message, text) {
  const name = message.member?.displayName || message.author.username;
  const dossier = getUserDossier(message.author.id);
  const recent = gatherRecentChatContext(8);
  const topics = loadHotTopics().slice(0, 3);
  const bucket = hourBucket();
  const sit = loadAnalysis();
  const lower = String(text || "").toLowerCase().trim();

  const overlap = recent.find((s) => {
    if (s.authorId === message.author.id) return false;
    const a = s.text.toLowerCase();
    const b = lower;
    if (b.length < 3) return false;
    return a.includes(b.slice(0, Math.min(10, b.length)));
  });

  if (overlap && Math.random() < 0.45) {
    return pickLine(message.author.id, [
      `${name} — ${recallAsSpeech(overlap.authorName, overlap.text)}`,
      `yo ${name}. chat already went there`,
      `echo chamber ${name} — ${overlap.authorName} beat you to it`,
    ]);
  }

  if (topics[0] && Math.random() < 0.35) {
    return pickLine(message.author.id, [
      `sup ${name}. everyone's on **${topics[0].word}**`,
      `hey ${name} — **${topics[0].word}** again huh`,
      `${name} feeding the **${topics[0].word}** arc`,
      `wsg ${name}. chat's stuck on **${topics[0].word}**`,
    ]);
  }

  if (sit?.topSpeakers?.[0] && Math.random() < 0.28) {
    const top = sit.topSpeakers[0];
    return pickLine(message.author.id, [
      `sup ${name}`,
      `${name} — ${top.authorName}'s been loud today`,
      `hey ${name}. ${top.authorName} been carrying chat`,
      `${name}!! finally. ${top.authorName} needed backup`,
    ]);
  }

  if (dossier?.messageCount > 8 && dossier.lastSnippet && Math.random() < 0.3) {
    const snip = topicFromSnippet(dossier.lastSnippet);
    return pickLine(message.author.id, [
      `yo ${name}`,
      snip && snip !== "that" ? `hey ${name} — last time you were on ${snip}` : `hey ${name}`,
      `${name} returns. suspicious`,
      `wsg ${name}. miss anything?`,
    ]);
  }

  // Main path: big GREET pool + time-of-day extras (anti-repeat via pickLine)
  const timePool = {
    morning: [
      `gm ${name}`,
      `morning ${name}`,
      `gm ${name} — coffee or cope`,
      `${name} up early? respected`,
    ],
    afternoon: [
      `hey ${name}`,
      `sup ${name}`,
      `afternoon ${name}`,
      `yo ${name} whats good`,
    ],
    evening: [
      `evening ${name}`,
      `yo ${name}`,
      `hey ${name} — night shift?`,
      `wsg ${name}`,
    ],
    night: [
      `late ${name}`,
      `yo ${name}`,
      `${name} vampire hours`,
      `gn energy already ${name}? or staying`,
    ],
  };

  const pool = [
    ...GREET.map((g) => g.replaceAll("{name}", name)),
    ...(timePool[bucket] || timePool.afternoon),
    `hi ${name}`,
    `${name}!`,
    `hey ${name} don't leave me on read`,
    `yo ${name} entertain me`,
  ];

  return pickLine(message.author.id, pool);
}

function identityLine() {
  const v = [
    ch(KNOWN_CHANNELS["devlog-vortex"]),
    ch(KNOWN_CHANNELS["progress-vortex"]),
    ch(KNOWN_CHANNELS["announcements-vortex"]),
  ]
    .filter(Boolean)
    .join(" ");
  const loreBit = hasVortexLore() && v ? ` I watch ${v} too.` : "";
  return pickFlavor([
    `I'm Vortality — hang in chat and actually read the server.${loreBit}`,
    `vortality. I talk when I feel like it.${loreBit}`,
    `house bot. not a search engine, but I remember stuff.${loreBit}`,
  ]);
}

function openLine(message, text) {
  // Named channel shortcut — "where's help" → mention
  const named = resolveNamedChannel(text);
  const namedCh = named ? ch(named) : null;
  if (namedCh && /\b(where|which|what).*(channel|go|post|put)|channel\b/i.test(text)) {
    return pickFlavor([`that'd be ${namedCh}`, `${namedCh}`, `go ${namedCh}`]);
  }

  const hits = searchChatMemory(text, { limit: 3 });
  const sit = serverSituationBrief();
  const name = message.member?.displayName || message.author.username;

  if (hits.length) {
    const where = ch(hits[0].channelId);
    return pickFlavor([
      `${name} — ${recallAsSpeech(hits[0].authorName, hits[0].text, where)}`,
      `kinda related to what ${hits[0].authorName} was on about`,
    ]);
  }

  if (namedCh) {
    return pickFlavor([`maybe ${namedCh}?`, `check ${namedCh}`]);
  }

  if (sit.recent[0]) {
    return pickFlavor([
      `not sure. ${recentAsSpeech(sit.recent[0].authorName, sit.recent[0].text)}`,
      `hmm. spit it differently or drop a channel name`,
    ]);
  }

  return pickFlavor([
    `got nothing sharp — try a channel name or id`,
    `idk yet, ask again with more detail`,
  ]);
}

/* ─── main entry ─────────────────────────────────────────── */

export async function tryCognitiveReply(message, opts = {}) {
  const forceLocal = !!opts.forceLocal;
  const raw = String(message.content || "").trim();
  if (!raw || raw.length > 500) return false;

  const text = stripMentions(raw);
  if (!text && !extractSnowflake(raw)) return false;

  const pinged = mentionsBot(message);
  const reply = replyToBot(message);
  const active = isActiveDialogue(message.author.id);
  const intent = detectIntent(text || raw, message);
  if (!intent) return false;

  // Don't steal random mid-chat unless engaged with us or clear structured query
  const structured = [
    "entity",
    "member",
    "roleMembers",
    "search",
    "situation",
    "counts",
    "identity",
    "vortex",
    "namedChannel",
  ].includes(intent.type);
  if (!pinged && !reply && !active && !structured) {
    if (intent.type === "social" && text.length <= 8 && Math.random() > 0.18) return false;
    if (intent.type === "social" && text.length > 8) return false;
    if (intent.type === "banter") return false;
    if (intent.type === "open") return false;
  }

  // Ensure analysis exists
  if (!loadAnalysis() && structured) {
    try {
      rebuildAnalysisIndex();
    } catch {
      /* noop */
    }
  }

  // Defer meaty @ / reply-to-bot Qs to Gemini (token path) — unless fallback
  if (
    !forceLocal &&
    geminiEnabled() &&
    (pinged || reply) &&
    ["vortex", "situation", "open", "search", "identity"].includes(intent.type)
  ) {
    return false;
  }

  switch (intent.type) {
    case "banter": {
      const dialogue = getDialogue(message.author.id);
      return speak(message, banterLine(intent.banter, message.member?.displayName || message.author.username, dialogue), {
        intent: "banter",
        cdKey: null,
        flavorMode: "natural",
      });
    }

    case "identity":
      return speak(message, identityLine(), { intent: "identity", cdKey: "cog:id", cdMs: 30_000 });

    case "vortex":
      return speak(message, answerAboutVortex(intent.query || text), {
        intent: "vortex",
        cdKey: "cog:vortex",
        cdMs: 18_000,
        flavorMode: "natural",
      });

    case "namedChannel": {
      const id = resolveNamedChannel(intent.query || text);
      const mention = id ? ch(id) : null;
      if (!mention) return false;
      return speak(
        message,
        pickFlavor([`that'd be ${mention}`, `${mention}`, `go ${mention}`]),
        { intent: "namedChannel", entity: id, cdKey: "cog:named", cdMs: 10_000 },
      );
    }

    case "situation":
      return speak(message, formatSituation(), {
        intent: "situation",
        cdKey: "cog:sit",
        cdMs: 20_000,
        flavorMode: "natural",
      });

    case "counts": {
      const index = loadMemoryIndex();
      const analysis = loadAnalysis();
      let line = `dump census: **${index.channelCount}** channels · **${index.roleCount}** roles · **${index.memberCount}** members`;
      if (/message|msg/i.test(intent.query)) {
        line += ` · **${analysis?.humanMessages || 0}** human msgs indexed`;
      }
      return speak(message, line, { intent: "counts", cdKey: "cog:counts", cdMs: 15_000 });
    }

    case "search": {
      const q = intent.query?.slice(0, 80) || text;
      const hits = searchChatMemory(q, { limit: 6 });
      return speak(message, formatSearchHits(hits, q), {
        intent: "search",
        cdKey: "cog:search",
        cdMs: 15_000,
      });
    }

    case "roleMembers": {
      const pack = membersWithRole(intent.query);
      if (!pack) {
        return speak(message, `no role matching "${intent.query.slice(0, 40)}" in the dump`, {
          intent: "roleMembers",
          cdKey: "cog:role",
          cdMs: 12_000,
        });
      }
      return speak(message, formatRoleBrief(pack), {
        intent: "roleMembers",
        entity: pack.role.id,
        cdKey: "cog:role",
        cdMs: 12_000,
      });
    }

    case "member": {
      const profile = getSpeakerProfile(intent.query || extractSnowflake(text));
      if (!profile) {
        return speak(message, `nobody in the member dump matches that`, {
          intent: "member",
          cdKey: "cog:mem",
          cdMs: 12_000,
        });
      }
      return speak(message, formatMemberBrief(profile), {
        intent: "member",
        entity: profile.member.id,
        cdKey: "cog:mem",
        cdMs: 12_000,
      });
    }

    case "entity": {
      const snow = intent.snow || extractSnowflake(text);
      const q = snow || intent.query;
      const bareId = !!intent.bareId;

      // Prefer channel brief for "what's this channel" + id
      const channelFirst =
        bareId ||
        /\bchannel\b/i.test(text) ||
        (!/\brole\b/i.test(text) && !/\b(who|user|member)\b/i.test(text));

      if (channelFirst) {
        const brief = getChannelBrief(q);
        if (brief) {
          return speak(message, formatChannelBrief(brief, { bareId }), {
            intent: "entity",
            entity: brief.channel.id,
            cdKey: "cog:ent",
            cdMs: 8_000,
          });
        }
      }

      const rolePack = membersWithRole(q);
      if (rolePack && (/\brole\b/i.test(text) || rolePack.role.id === snow || bareId)) {
        const roleLine = bareId
          ? `that's ${role(rolePack.role.id) || `**${rolePack.role.name}**`}`
          : formatRoleBrief(rolePack);
        return speak(message, roleLine, {
          intent: "entity",
          entity: rolePack.role.id,
          cdKey: "cog:ent",
          cdMs: 8_000,
        });
      }

      const brief = getChannelBrief(q);
      if (brief) {
        return speak(message, formatChannelBrief(brief, { bareId }), {
          intent: "entity",
          entity: brief.channel.id,
          cdKey: "cog:ent",
          cdMs: 8_000,
        });
      }

      const profile = getSpeakerProfile(q);
      if (profile) {
        const memLine = bareId
          ? `that's ${userLabel(profile.member.id, profile.member.displayName || profile.member.username)}`
          : formatMemberBrief(profile);
        return speak(message, memLine, {
          intent: "entity",
          entity: profile.member.id,
          cdKey: "cog:ent",
          cdMs: 8_000,
        });
      }

      if (snow) {
        return speak(message, `don't recognize \`${snow}\` yet — might need a fresh scan`, {
          intent: "entity",
          cdKey: "cog:ent",
          cdMs: 10_000,
        });
      }
      return false;
    }

    case "social":
      return speak(message, socialLine(message, text), {
        intent: "social",
        cdKey: active || reply || pinged ? null : "cog:social",
        cdMs: 18_000,
        flavorMode: "natural",
      });

    case "open":
      return speak(message, openLine(message, text), {
        intent: "open",
        cdKey: "cog:open",
        cdMs: 18_000,
      });

    default:
      return false;
  }
}
