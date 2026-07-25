/** Tiny JSON persistence under data/temp/memory/topics/ */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const TOPICS = join(__dirname, "..", "..", "..", "..", "data", "temp", "memory", "topics");

export function topicsPath(name) {
  return join(TOPICS, name);
}

export function readJsonFile(name, fallback) {
  const path = topicsPath(name);
  try {
    if (!existsSync(path)) return fallback;
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return fallback;
  }
}

export function writeJsonFile(name, data) {
  mkdirSync(TOPICS, { recursive: true });
  writeFileSync(topicsPath(name), `${JSON.stringify(data, null, 2)}\n`, "utf8");
}
