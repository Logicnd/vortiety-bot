import config from "../config.js";

/**
 * Strip characters illegal in HTTP header values (Cookie / custom headers).
 */
export function normalizeSessionCookie(raw) {
  return String(raw || "")
    .replace(/[\r\n\x00-\x1f\x7f]/g, "")
    .trim();
}

export function isValidSessionCookie(raw) {
  const cookie = normalizeSessionCookie(raw);
  if (!cookie || cookie.length < 8) return false;
  if (!/^[ -~]+$/.test(cookie)) return false;
  return /=/.test(cookie);
}

/** True when a value is safe for Node HTTP header assignment. */
export function isHeaderSafeSession(raw) {
  const cookie = normalizeSessionCookie(raw);
  if (!isValidSessionCookie(cookie)) return false;
  return !/[^\t\x20-\x7e\x80-\xff]/.test(cookie);
}

function xorBuffer(input, keyBuf) {
  const out = Buffer.alloc(input.length);
  for (let i = 0; i < input.length; i += 1) {
    out[i] = input[i] ^ keyBuf[i % keyBuf.length];
  }
  return out;
}

export function encryptSession(text, key = config.sessionSecret) {
  const input = Buffer.from(String(text || ""), "utf8");
  const keyBuf = Buffer.from(String(key || ""), "utf8") || Buffer.from("fallback");
  return xorBuffer(input, keyBuf.length ? keyBuf : Buffer.from("fallback")).toString("base64");
}

export function decryptSession(encoded, key = config.sessionSecret) {
  const input = Buffer.from(String(encoded || ""), "base64");
  const keyBuf = Buffer.from(String(key || ""), "utf8") || Buffer.from("fallback");
  return xorBuffer(input, keyBuf.length ? keyBuf : Buffer.from("fallback")).toString("utf8");
}
