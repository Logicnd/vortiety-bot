import { readFileSync, writeFileSync, mkdirSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { logger } from "../../../utils/logger.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, "..", "..", "..", "..", "data");

/**
 * Debounced JSON persistence — survives restarts.
 * @param {string} filename
 * @param {object} defaults
 * @param {{ debounceMs?: number }} opts
 */
export function createPersistentStore(filename, defaults, opts = {}) {
  const debounceMs = opts.debounceMs ?? 4000;
  const path = join(DATA_DIR, filename);
  let cache = null;
  let timer = null;
  let dirty = false;

  function ensureDir() {
    mkdirSync(DATA_DIR, { recursive: true });
  }

  function load() {
    if (cache) return cache;
    try {
      cache = { ...defaults, ...JSON.parse(readFileSync(path, "utf8")) };
    } catch {
      cache = structuredClone(defaults);
    }
    return cache;
  }

  function flush() {
    if (!dirty || !cache) return;
    ensureDir();
    writeFileSync(path, `${JSON.stringify(cache, null, 2)}\n`, "utf8");
    dirty = false;
  }

  function scheduleSave() {
    dirty = true;
    if (timer) return;
    timer = setTimeout(() => {
      timer = null;
      try {
        flush();
      } catch (error) {
        logger.warn(`persist flush failed (${filename})`, error);
      }
    }, debounceMs);
  }

  function get() {
    return load();
  }

  function set(next) {
    cache = next;
    dirty = true;
    scheduleSave();
  }

  function mutate(fn) {
    const data = load();
    fn(data);
    dirty = true;
    scheduleSave();
    return data;
  }

  process.on("beforeExit", flush);

  return { load, get, set, mutate, flush, path };
}
