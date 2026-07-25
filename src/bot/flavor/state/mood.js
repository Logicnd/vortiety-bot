/** Bot mood rotates hourly — affects reply/silence chances. */

const MOODS = ["chill", "hyped", "grumpy", "unhinged"];

let currentMood = "chill";
let moodSince = Date.now();

export function tickMood() {
  if (Date.now() - moodSince < 3_600_000) return currentMood;
  currentMood = MOODS[Math.floor(Math.random() * MOODS.length)];
  moodSince = Date.now();
  return currentMood;
}

export function getMood() {
  return tickMood();
}

/** @returns {{ silentChance: number, reactOnlyChance: number, bodyguardBias: number }} */
export function moodModifiers() {
  const m = getMood();
  switch (m) {
    case "chill":
      return { silentChance: 0.12, reactOnlyChance: 0.35, bodyguardBias: 0 };
    case "hyped":
      return { silentChance: 0.04, reactOnlyChance: 0.15, bodyguardBias: -0.1 };
    case "grumpy":
      return { silentChance: 0.08, reactOnlyChance: 0.28, bodyguardBias: 0.15 };
    case "unhinged":
      return { silentChance: 0.03, reactOnlyChance: 0.1, bodyguardBias: 0.25 };
    default:
      return { silentChance: 0.06, reactOnlyChance: 0.22, bodyguardBias: 0 };
  }
}
