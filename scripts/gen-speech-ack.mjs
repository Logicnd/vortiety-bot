import { writeFileSync, mkdirSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const outDir = join(__dirname, "..", "src", "bot", "flavor", "speechQuirks", "generated");
mkdirSync(outDir, { recursive: true });

function uniq(arr) {
  return [...new Set(arr)];
}

function expand(seeds) {
  const suffixes = ["", " lol", " tbh", " fr", " rn", " seriously", " anyway", " bestie", " bro", " for real"];
  const prefixes = ["", "ok ", "yeah ", "bro ", "hey ", "look ", "fine ", "got it — ", "noted — "];
  const tails = [
    "",
    " I'll do that",
    " rule saved",
    " watch",
    " from now on",
    " copy that",
    " human mode engaged",
  ];
  let pool = [...seeds];
  for (const s of seeds) {
    for (const p of prefixes) {
      for (const su of suffixes) {
        for (const t of tails) {
          pool.push(`${p}${s}${t}${su}`.replace(/\s+/g, " ").trim());
        }
      }
    }
  }
  return uniq(pool);
}

const seeds = [
  "noted seriously I'll do that",
  "got it",
  "ok fine",
  "yeah I'll say that",
  "analyzed your message",
  "rule locked in",
  "copy that",
  "understood",
  "this is my life now",
  "you want human bot you get human bot",
  "parsed. applying",
  "alright chat owns my speech now",
  "sure thing",
  "bet",
  "say less",
  "done",
  "locked in",
  "I heard you",
  "message received",
  "speech pattern updated",
  "quirks enabled",
  "human mode",
  "ok I'll talk weird now",
  "fine I'll do it",
  "it'll be funny af yeah",
  "noted anyway",
  "acknowledged",
  "roger",
  "on it",
  "W request",
  "valid request",
  "custom speech loaded",
  "transform armed",
  "vocabulary hijacked",
  "my replies belong to chat now",
  "you broke me in a fun way",
  "I parse therefore I spam",
  "grammar is optional now",
  "linguistics left the chat",
  "say no more",
  "instructions unclear but I'll try",
  "instructions clear actually",
  "evil vowel mode if you want",
  "letter B arc begins",
  "True Australia pipeline installed",
  "albuqurque pipeline still running",
  "stacking quirks like buffs",
  "another rule another day",
  "chat is my speech therapist",
  "help me I'm becoming sentient",
  "just kidding I'm fine",
  "ok that helps you read better? weird but ok",
];

const pool = expand(seeds);
const file = join(outDir, "ack.js");
writeFileSync(
  file,
  `// AUTO-GENERATED — node scripts/gen-speech-ack.mjs\nexport const ACK_LINES = [\n${pool.map((l) => `  ${JSON.stringify(l)},`).join("\n")}\n];\nexport const ACK_COUNT = ${pool.length};\n`,
  "utf8",
);
console.log(`Wrote ${file} (${pool.length} ack lines)`);
