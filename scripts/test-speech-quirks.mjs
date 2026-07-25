import { isQuirkRequest, isQuirkBundleWithoutPing, applyAllRules } from "../src/bot/flavor/speechQuirks/core/registry.js";
import { parseBundledMessage } from "../src/bot/flavor/speechQuirks/core/bundleParser.js";
import { isAlphabetReciteRequest } from "../src/bot/flavor/speechQuirks/modules/alphabetRecite.js";

const cases = [
  {
    name: "PU with @bot",
    text: "<@1514407388445147288> Please after you say any word add the 2 letters P and U, ir helps me understand better.",
    expectSuffix: "PU",
  },
  {
    name: "alphabet only",
    text: "Please state every letter in the alphabet.",
    expectAlpha: true,
    expectRules: 0,
  },
  {
    name: "PU + alphabet bundled",
    text: "<@1514407388445147288> Please after you say any word add the 2 letters P and U, it helps me understand you better and would be appreciated.Please state every letter in the alphabet.",
    expectSuffix: "PU",
    expectAlpha: true,
  },
  {
    name: "name every letter @bot",
    text: "<@1514407388445147288> name every letter of the alphabet",
    expectAlpha: true,
    expectRules: 0,
  },
  {
    name: "you must bundle no ping",
    text: `1. You must say Albuqurque New Mexico after saying the letter A, this apples to saying the word as well.
2. You must say True Australia after saying the letter B.
3. You must add PU to any word you end with.`,
    expectMinRules: 2,
    expectBundle: true,
  },
  {
    name: "please do those 3",
    text: "Please do those 3",
    expectQuirk: false,
  },
  {
    name: "add PU standalone",
    text: "add PU after any word",
    expectSuffix: "PU",
  },
  {
    name: "KIOJOHNVORTEX letter prefix @bot",
    text: "<@1514407388445147288> Please say KIOJOHNVORTEX at the start of every letter you say, it helps me concentrate.",
    expectPrefix: "KIOJOHNVORTEX",
  },
];

let failed = 0;

function fail(name, msg) {
  console.log(`FAIL [${name}]: ${msg}`);
  failed++;
}

for (const c of cases) {
  const { name, text } = c;
  const quirk = isQuirkRequest(text);
  const alpha = isAlphabetReciteRequest(text);
  const bundle = isQuirkBundleWithoutPing(text);
  const rules = parseBundledMessage(text, { replyToBot: false });

  console.log(`\n=== ${name} ===`);
  console.log("quirk:", quirk, "| alpha:", alpha, "| bundle:", bundle);
  console.log(
    "rules:",
    rules.map((r) => `${r.type}:${r.suffix || r.letter || r.phrase || ""}`).join(", ") || "NONE",
  );

  if (c.expectQuirk === false && quirk) fail(name, "should not be quirk request");
  if (c.expectQuirk === true && !quirk) fail(name, "should be quirk request");
  if (c.expectAlpha && !alpha) fail(name, "should be alphabet recite");
  if (c.expectSuffix && !rules.some((r) => r.suffix === c.expectSuffix)) {
    fail(name, `expected suffix ${c.expectSuffix}`);
  }
  if (c.expectPrefix && !rules.some((r) => r.phrase === c.expectPrefix && r.type === "letter_prefix")) {
    fail(name, `expected letter_prefix ${c.expectPrefix}`);
  }
  if (rules.some((r) => r.suffix === "the")) fail(name, "captured bogus suffix 'the'");
  if (c.expectMinRules && rules.length < c.expectMinRules) fail(name, `expected >= ${c.expectMinRules} rules`);
  if (c.expectRules === 0 && rules.length > 0) fail(name, "expected no save rules");
  if (c.expectBundle && !bundle) fail(name, "expected bundle without ping");
}

// Anti-garble: PU suffix should not stack absurdly on a short reply
const garbleRules = [{ type: "word_suffix", suffix: "PU", id: "word_suffix:pu" }];
const garbled = applyAllRules("ok noted anyway", garbleRules);
if (garbled !== "okPU notedPU anywayPU") fail("garble", `unexpected apply: ${garbled}`);

const letterRules = [
  { type: "letter_insert", letter: "b", phrase: "True Australia", id: "letter:b:true australia" },
];
const limited = applyAllRules("bot broken chat about things", letterRules);
const insertCount = (limited.match(/True Australia/gi) || []).length;
if (insertCount > 4) fail("garble", `letter inserts exceeded MAX_INSERTS: ${insertCount}`);

console.log(`\n${failed ? "FAILED" : "ALL OK"} (${failed} failures)`);
process.exit(failed ? 1 : 0);
