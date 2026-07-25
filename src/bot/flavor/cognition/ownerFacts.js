/**
 * Owner-taught long-term facts — survive restarts, fed into Gemini context.
 */
import { readJsonFile, writeJsonFile } from "./persist.js";

const FILE = "owner-facts.json";
const MAX_FACTS = 80;

function load() {
  return readJsonFile(FILE, { facts: [] });
}

function save(data) {
  writeJsonFile(FILE, data);
}

export function listFacts() {
  return load().facts || [];
}

export function addFact(text, { by = null, byName = null } = {}) {
  const data = load();
  const fact = {
    id: `f_${Date.now().toString(36)}`,
    text: String(text || "").trim().slice(0, 400),
    by,
    byName,
    at: new Date().toISOString(),
  };
  if (!fact.text) return null;
  data.facts = [fact, ...(data.facts || [])].slice(0, MAX_FACTS);
  save(data);
  return fact;
}

export function removeFact(query) {
  const data = load();
  const q = String(query || "").toLowerCase();
  const before = data.facts?.length || 0;
  data.facts = (data.facts || []).filter(
    (f) => f.id !== query && !f.text.toLowerCase().includes(q),
  );
  save(data);
  return before - (data.facts.length || 0);
}

export function factsContextBlock(limit = 12) {
  const facts = listFacts().slice(0, limit);
  if (!facts.length) return "(none taught yet)";
  return facts.map((f, i) => `${i + 1}. ${f.text}`).join("\n");
}
