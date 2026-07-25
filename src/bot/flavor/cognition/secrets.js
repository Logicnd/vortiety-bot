/**
 * Local secrets — data/secrets.json (gitignored). Not committed.
 */
import { readFileSync, existsSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const SECRETS_PATH = join(__dirname, "..", "..", "..", "..", "data", "secrets.json");

let cache = null;

export function loadSecrets() {
  if (cache) return cache;
  if (process.env.GEMINI_API_KEY) {
    cache = { geminiApiKey: process.env.GEMINI_API_KEY };
    return cache;
  }
  try {
    if (existsSync(SECRETS_PATH)) {
      cache = JSON.parse(readFileSync(SECRETS_PATH, "utf8")) || {};
      return cache;
    }
  } catch {
    /* noop */
  }
  cache = {};
  return cache;
}

export function getGeminiApiKey() {
  return loadSecrets().geminiApiKey || null;
}
