import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { writeFileSync, mkdirSync } from "fs";

const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "src", "bot", "flavor", "voice");
mkdirSync(dir, { recursive: true });

const seeds = {
  DIVERT_HELP: [
    "bug stuff goes in {channel} — repro steps or screenshot or I'm guessing",
    "{channel}. that's where bugs live. not here",
    "wrong zip code buddy → {channel}",
    "I can't fix playvortex from general chat go {channel}",
    "help channel exists for a reason {channel}",
    "drop that in {channel} with steps pls",
    "devs skim {channel} not random chat scroll",
    "🛠️ {channel} — tell them what broke",
  ],
  DIVERT_SUGGEST: [
    "ideas go in {channel} forum post or it didn't happen",
    "{channel} — make a thread be specific",
    "suggestion? {channel}. screenshots help",
    "feature brain goes in {channel} not chat void",
    "post it in {channel} I'll pretend I saw it first",
  ],
  DIVERT_SHOWCASE: [
    "profile flex → {channel} that's literally what it's for",
    "{channel} wants your screenshots",
    "wrong channel king post in {channel}",
    "showcase channel {channel} go crazy",
    "rate my profile energy belongs in {channel}",
  ],
  DIVERT_ECONOMY: [
    "vp talk → {channel} we're among normies here",
    "{channel} is the vertex coin temple",
    "daily shop grind discourse in {channel}",
    "economy channel {channel} — chat is for vibes",
    "go {channel} and scream about midnight theme there",
  ],
  DIVERT_COMMANDS: [
    "/link lives in {channel} like I live in your mentions",
    "{channel} — do /link there paste in extension done",
    "link questions → {channel} one time setup",
    "commands channel {channel} has the magic words",
  ],
  DIVERT_LEAKS: [
    "leak talk → {channel} 👀",
    "{channel} for spoilers and chaos",
    "datamine in {channel} not general",
    "spoilers go {channel} I'm not your filter",
  ],
  DIVERT_UPDATES: [
    "changelog stuff is {channel}",
    "updates channel {channel} — read or ask there",
    "when update → check {channel} first",
  ],
  DIVERT_START: [
    "rules and onboarding → {channel}",
    "read {channel} before you get bodyguarded",
    "{channel} has the server map",
    "start here {channel} trust me",
  ],
  DIVERT_CHAT: [
    "ok that's a whole essay for {channel}",
    "rant unlocked — {channel} is that way",
    "take the novel to {channel}",
    "commands channel isn't your diary {channel} exists",
  ],
  DIVERT_GENERIC: [
    "wrong channel — try {channel}",
    "{channel} is probably what you want",
    "redirecting your brain to {channel}",
    "not here. {channel}.",
    "I'm gonna point at {channel} and walk away",
    "chat is for vibes {channel} is for this",
  ],
  DIVERT_SASS: [
    "bestie no. {channel}.",
    "I love the confidence wrong channel tho → {channel}",
    "main character in the wrong room {channel}",
    "you're cooking but in the wrong kitchen {channel}",
    "GPS recalculating… {channel}",
    "wrong door. {channel}. bye",
  ],
  INSTALL_HELP: [
    "extension install help → {channel} or /help",
    "chrome only rn — details in {channel}",
    "download/install questions {channel}",
    "enable extension in chrome flags etc ask {channel}",
  ],
};

function expand(arr) {
  const suffixes = ["", " lol", " tbh", " fr", " pls", " bro"];
  const out = [...arr];
  for (const s of arr) {
    for (const su of suffixes) out.push(s + su);
  }
  return [...new Set(out)];
}

for (const [name, arr] of Object.entries(seeds)) {
  const pool = expand(arr);
  writeFileSync(
    join(dir, `${name.toLowerCase().replace(/_/g, "-")}.js`),
    `export const ${name} = [\n${pool.map((l) => `  ${JSON.stringify(l)},`).join("\n")}\n];\n`,
  );
}

const exports = Object.keys(seeds);
writeFileSync(
  join(dir, "divert-index.js"),
  exports.map((e) => `export { ${e} } from "./${e.toLowerCase().replace(/_/g, "-")}.js";`).join("\n") + "\n",
);

console.log("divert voice ok", exports.length);
