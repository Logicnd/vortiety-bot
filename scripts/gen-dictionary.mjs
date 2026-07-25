import { writeFileSync, mkdirSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const outDir = join(__dirname, "..", "src", "bot", "flavor", "dictionary", "generated");
mkdirSync(outDir, { recursive: true });

function uniq(arr) {
  return [...new Set(arr.filter(Boolean))];
}

function cartesian(a, b, joiner = " ") {
  const out = [];
  for (const x of a) for (const y of b) out.push(`${x}${joiner}${y}`.replace(/\s+/g, " ").trim());
  return out;
}

const PRODUCTS = [
  "extension", "vortex07", "vortex", "playvortex", "vortality", "vertex", "vertexcoin",
  "discord bot", "chrome extension", "browser extension", "vortex extension", "the extension",
  "the site", "playvortex site", "vortex ui", "retro layout", "2007 layout", "forum ui",
  "profile page", "guestbook", "catalog", "economy", "daily vp", "search bar", "friends list",
  "theme", "midnight theme", "legend badge", "showcase", "link system", "discord link",
];

const BUG_STATES = [
  "broken", "buggy", "glitching", "crashing", "not working", "doesnt work", "doesn't work",
  "not loading", "failed to load", "white screen", "blank page", "frozen", "stuck", "laggy",
  "erroring", "throwing errors", "404", "500 error", "api error", "cors error", "console error",
  "visual bug", "layout bug", "ui bug", "css bug", "javascript error", "infinite loop",
  "nothing shows", "page blank", "extension crash", "site crash", "broken layout", "misaligned",
  "overlap bug", "text cut off", "buttons dead", "click not working", "hover broken",
];

const BUG_PREFIX = [
  "my", "the", "this", "your", "why is", "why is my", "help my", "fix my", "report",
  "serious", "weird", "random", "new", "old", "latest", "after update", "since update",
];

const QUESTION_START = [
  "how do i", "how to", "where is", "where do i", "what is", "what's", "whats", "why is",
  "why does", "why cant", "why can't", "can i", "can you", "does anyone know", "anyone know",
  "help with", "need help with", "stuck on", "issue with", "problem with", "trouble with",
];

const ECONOMY_TERMS = [
  "vp", "vertex points", "vertex coin", "vertexcoin", "daily", "daily vp", "economy",
  "earn vp", "get vp", "free vp", "vp grind", "vp farm", "shop", "catalog item", "buy",
  "purchase", "balance", "wallet", "reward", "rewards", "claim daily", "daily claim",
  "streak", "login reward", "coin balance", "spend vp", "refund", "price", "too expensive",
  "cheap item", "legend grind", "1200 vp", "midnight unlock", "theme unlock", "badge grind",
];

const LINK_TERMS = [
  "link", "linked", "linking", "unlink", "unlink account", "discord link", "link discord",
  "link roblox", "link account", "connect account", "oauth", "verify link", "link broken",
  "link failed", "link not working", "how to link", "link status", "already linked",
  "wrong account linked", "relink", "re-link", "link token", "link gate", "link session",
];

const INSTALL_TERMS = [
  "install", "installed", "installing", "uninstall", "reinstall", "load unpacked",
  "chrome web store", "enable extension", "extension permissions", "manifest", "side load",
  "developer mode", "chrome flags", "cant install", "won't install", "install guide",
  "setup extension", "first time setup", "how to install", "install broken", "install help",
];

const EXTENSION_TERMS = [
  "extension", "vortex07", "v07", "chrome ext", "browser mod", "userscript", "tampermonkey",
  "content script", "manifest v3", "retro mode", "2007 mode", "classic ui", "old roblox ui",
  "forum mod", "profile mod", "hover card", "game rating", "reputation", "social features",
  "friends carousel", "search mod", "layout mod", "dark mode", "settings panel", "popup",
  "background script", "service worker", "catalog preview", "economy ui", "vertex coin ui",
];

const SCAM_TERMS = [
  "free robux", "free nitro", "nitro generator", "robux generator", "steam gift", "crypto giveaway",
  "discord nitro free", "click this link", "verify account", "account suspended", "you won",
  "claim prize", "airdrop", "wallet connect", "seed phrase", "phishing", "fake nitro",
  "scam link", "suspicious link", "malware", "token logger", "stealer", "grabber",
  "fake login", "discord mod application", "staff application scam", "giveaway bot scam",
];

const SOCIAL_GREET = [
  "hi", "hello", "hey", "yo", "sup", "wsg", "what's up", "whats up", "gm", "gn", "good morning",
  "good night", "welcome back", "welcome", "howdy", "hiya", "heyyy", "yooo", "ayy", "morning chat",
];

const SOCIAL_THANKS = [
  "thanks", "thank you", "ty", "tysm", "thx", "appreciate it", "much appreciated", "W bot",
  "W help", "goated", "legend", "based", "valid", "real one", "goat", "mvp", "saved me",
];

const SOCIAL_LAUGH = [
  "lol", "lmao", "lmfao", "rofl", "💀", "😭", "dead", "im dead", "crying", "bruh", "bro what",
  "nah", "hell nah", "no way", "cap", "no cap", "fr", "ong", "sheesh", "yooo", "insane",
];

const DRAMA = [
  "ratio", "cope", "seethe", "mad", "pressed", "L", "big L", "skill issue", "touch grass",
  "who asked", "ok and", "didn't ask", "didnt ask", "stay mad", "rent free", "mid", "trash take",
  "bad take", "weird take", "hot take", "controversial", "argument", "debate", "heated",
];

const RETRO_ROBLOX = [
  "2007", "2006", "2008", "classic roblox", "old roblox", "tix", "tickets", "robux", "noob",
  "obby", "tycoon", "simulator", "roleplay", "rp game", "free model", "free decal", "catalog",
  "limited", "limiteds", "trade", "trading", "group shout", "place visit", "badge", "tool",
  "gear", "hat", "face", "shirt", "pants", "avatar", "character", "spawn", "baseplate",
  "studio", "builderman", "guest", "guest 666", "scary myth", "creepypasta", "urban legend",
  "retro ui", "old ui", "classic ui", "blocky", "stud", "brick", "part", "model", "script",
  "localscript", "serverscript", "exploit", "executor", "synapse", "script kiddie", "fe game",
  "r15", "r6", "animation", "emote", "dance", "morph", "admin commands", "fly script",
];

const RETRO_MODIFIERS = [
  "classic", "old school", "nostalgia", "nostalgic", "retro", "vintage", "OG", "original",
  "remember when", "back in", "back when", "miss old", "bring back", "rip", "gone forever",
];

const PROFILE_TERMS = [
  "profile", "showcase", "theme", "midnight", "legend", "guestbook", "wall post", "status",
  "bio", "avatar frame", "profile song", "profile badge", "friend count", "followers",
  "showcase slot", "theme preview", "custom css", "profile layout", "profile banner",
];

const BOT_TERMS = [
  "vortality", "bodyguard", "bot down", "bot offline", "bot broken", "bot lag", "slash command",
  "deploycmds", "command not found", "interaction failed", "bot perms", "bot role", "ping bot",
  "mention bot", "good bot", "bad bot", "best bot", "worst bot", "bot sucks", "bot W",
];

const ADMIN_JOKE = [
  "ban me", "kick me", "mute me", "timeout me", "mod me", "make me admin", "give me perms",
  "i am admin", "im admin", "owner pls", "promote me", "staff when", "can i be mod",
];

const SUGGEST = [
  "suggestion", "feature request", "idea", "you should add", "please add", "add this",
  "would be cool if", "can you add", "new feature", "quality of life", "qol", "improve",
  "make it so", "option for", "toggle for", "setting for", "customize", "customization",
];

const RULES = [
  "rules", "server rules", "read rules", "what are the rules", "rule break", "breaking rules",
  "tos", "terms of service", "guidelines", "community guidelines", "no spam", "no nsfw",
];

const LEAK = [
  "leak", "leaked", "spoiler", "datamine", "data mine", "unreleased", "upcoming feature",
  "secret channel", "hidden feature", "source code leak", "dev build", "beta access",
];

const UPDATE = [
  "update", "updated", "patch notes", "changelog", "new version", "latest version", "release",
  "hotfix", "rollback", "maintenance", "downtime", "scheduled maintenance", "when update",
];

const SHOWCASE = [
  "showcase", "show case", "show off", "flex profile", "rate my profile", "profile check",
  "profile review", "theme check", "setup check", "how's my profile", "profile W",
];

const INTERNET_SLANG = [
  "based", "cringe", "sus", "sussy", "bussin", "slay", "ate", "delulu", "rizz", "gyatt",
  "sigma", "alpha", "beta", "chad", "gigachad", "npc", "main character", "side character",
  "canon event", "core memory", "touch grass", "chronically online", "terminally online",
  "brain rot", "brainrot", "skibidi", "fanum tax", "ohio", "only in ohio", "blud", "jit",
  "fam", "bestie", "chat is this real", "chat", "real", "fake", "lowkey", "highkey",
  "deadass", "no shot", "big back", "its giving", "slay queen", "periodt", "and i oop",
  "sheesh", "bussin fr", "valid fr", "W take", "L take", "massive W", "massive L",
];

const TYPOS = (word) => {
  const out = [word];
  const pairs = [
    ["o", "0"], ["i", "1"], ["e", "3"], ["a", "@"], ["s", "5"], ["t", "7"],
  ];
  for (const [a, b] of pairs) {
    if (word.includes(a)) out.push(word.replace(a, b));
    if (word.includes(b)) out.push(word.replace(b, a));
  }
  if (word.endsWith("ing")) out.push(word.slice(0, -3) + "in");
  if (word.endsWith("tion")) out.push(word.replace("tion", "shun"));
  return out;
};

function expandCategory(seeds, extras = []) {
  let pool = [...seeds, ...extras];
  pool = cartesian(BUG_PREFIX.slice(0, 12), seeds.slice(0, 40));
  pool.push(...cartesian(QUESTION_START, seeds.slice(0, 30)));
  pool.push(...cartesian(PRODUCTS.slice(0, 20), BUG_STATES.slice(0, 25)));
  for (const s of seeds.slice(0, 60)) pool.push(...TYPOS(s));
  return uniq(pool);
}

async function collectSeedTerms() {
  const { ALL_LEXICONS } = await import("../src/bot/flavor/dictionary/matcher.js");
  /** @type {Record<string, string[]>} */
  const byId = {};
  for (const lex of ALL_LEXICONS) {
    if (!lex.terms?.length) continue;
    byId[lex.id] = uniq([...(byId[lex.id] || []), ...lex.terms]);
  }
  return byId;
}

function buildBulk() {
  const bulk = {
    bug: expandCategory(BUG_STATES, cartesian(PRODUCTS, BUG_STATES)),
    suggest: expandCategory(SUGGEST),
    showcase: expandCategory(SHOWCASE),
    leak: expandCategory(LEAK),
    updates: expandCategory(UPDATE),
    rules: expandCategory(RULES),
    scam: expandCategory(SCAM_TERMS),
    phish: expandCategory(SCAM_TERMS.slice(0, 40), ["verify discord", "login here", "secure your account"]),
    drama: expandCategory(DRAMA),
    retro: expandCategory(RETRO_ROBLOX, cartesian(RETRO_MODIFIERS, RETRO_ROBLOX.slice(0, 80))),
    myth: expandCategory(["guest 666", "scary myth", "creepypasta", "cursed game", " haunted ", "ARG"]),
    economy: expandCategory(ECONOMY_TERMS, cartesian(["how to get", "where is my", "lost my"], ECONOMY_TERMS.slice(0, 30))),
    link: expandCategory(LINK_TERMS),
    extension: expandCategory(EXTENSION_TERMS, cartesian(RETRO_MODIFIERS, EXTENSION_TERMS.slice(0, 25))),
    install: expandCategory(INSTALL_TERMS),
    greet: expandCategory(SOCIAL_GREET),
    social: expandCategory([...SOCIAL_THANKS, ...SOCIAL_LAUGH, ...INTERNET_SLANG]),
    laugh: expandCategory(SOCIAL_LAUGH),
    who: expandCategory(
      ["who made", "who built", "who owns", "who runs", "who dev", "who created", "who is"],
      cartesian(["who made", "who built", "who owns"], ["vortality", "vortex07", "playvortex", "this server", "the extension"]),
    ),
    adminJoke: expandCategory(ADMIN_JOKE),
    profile: expandCategory(PROFILE_TERMS),
    bot: expandCategory(BOT_TERMS),
  };

  // Mass internet slang bucket mapped to social lexicon
  bulk.social.push(...INTERNET_SLANG);
  bulk.social.push(...cartesian(["that's", "thats", "this is", "bro that's"], INTERNET_SLANG.slice(0, 80)));
  bulk.retro.push(...cartesian(RETRO_MODIFIERS, RETRO_ROBLOX));
  bulk.retro.push(...cartesian(["remember", "miss", "bring back"], RETRO_ROBLOX.slice(0, 100)));

  // Roblox game genre explosion → retro
  const genres = ["obby", "tycoon", "simulator", "rp", "roleplay", "fps", "horror", "story", "pvp", "fighting", "racing", "building", "sandbox", "survival", "tower defense", "clicker", "idle", "tycoon", "adopt me style", "dress up", "fashion", "music", "dance", "concert", "hangout", "social", "cafe", "restaurant", "hotel", "school", "military", "police", "prison", "jailbreak style", "bloxburg style", "arsenal style", "bedwars style", "doors style", "mm2 style"];
  const genreMods = ["best", "worst", "popular", "dead", "underrated", "overrated", "classic", "new", "old", "mid", "peak", "boring", "fun", "trash", "fire"];
  bulk.retro.push(...cartesian(genreMods, genres));
  bulk.retro.push(...cartesian(["roblox"], genres));

  // Question forms for every major product area
  for (const q of QUESTION_START) {
    for (const p of PRODUCTS) bulk.extension.push(`${q} ${p}`);
    for (const e of ECONOMY_TERMS.slice(0, 40)) bulk.economy.push(`${q} ${e}`);
    for (const l of LINK_TERMS.slice(0, 30)) bulk.link.push(`${q} ${l}`);
  }

  return bulk;
}

async function main() {
  const seeds = await collectSeedTerms();
  const bulk = buildBulk();

  for (const [id, terms] of Object.entries(seeds)) {
    bulk[id] = uniq([...(bulk[id] || []), ...terms]);
  }

  let total = 0;
  for (const [id, terms] of Object.entries(bulk)) {
    bulk[id] = uniq(terms.map((t) => String(t).toLowerCase().trim()).filter((t) => t.length >= 2 && t.length <= 72));
    total += bulk[id].length;
  }

  // Pad toward 10k with combinatorial social/retro if needed
  while (total < 10_000) {
    const extra = cartesian(
      ["bro", "chat", "ngl", "tbh", "fr", "lowkey", "highkey", "deadass"],
      [...RETRO_ROBLOX.slice(0, 50), ...INTERNET_SLANG.slice(0, 50), ...DRAMA.slice(0, 30)],
    ).slice(0, 10_000 - total);
    bulk.social.push(...extra);
    bulk.social = uniq(bulk.social);
    total = Object.values(bulk).reduce((s, arr) => s + arr.length, 0);
    if (extra.length === 0) break;
  }

  const file = join(outDir, "bulk.js");
  const lines = [
    "// AUTO-GENERATED — node scripts/gen-dictionary.mjs",
    `// ${total} terms across ${Object.keys(bulk).length} lexicon buckets`,
    "export const BULK_TERMS = {",
  ];
  for (const [id, terms] of Object.entries(bulk)) {
    lines.push(`  ${JSON.stringify(id)}: [`);
    for (const t of terms) lines.push(`    ${JSON.stringify(t)},`);
    lines.push("  ],");
  }
  lines.push("};");
  lines.push("");
  lines.push(`export const BULK_TERM_COUNT = ${total};`);
  lines.push("");

  writeFileSync(file, lines.join("\n"), "utf8");
  console.log(`Wrote ${file}`);
  console.log(`Total terms: ${total}`);
  for (const [id, terms] of Object.entries(bulk)) {
    console.log(`  ${id}: ${terms.length}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
