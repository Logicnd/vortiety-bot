import config from "../../config.js";

/** Discord inline emoji (custom VortexCoin from assets/VertexCoin.png). */
export const VERTEX_COIN = config.emojis.vertexCoin;

/** Public PNG URL for economy embed thumbnails. */
export const VERTEX_COIN_IMAGE = config.vertexCoinUrl;

export function formatVp(amount, { bold = true } = {}) {
  const value = Number(amount) || 0;
  const num = bold ? `**${value.toLocaleString("en-US")}**` : String(value);
  return `${VERTEX_COIN} ${num} VP`;
}

export function formatVpDelta(amount) {
  const value = Number(amount) || 0;
  const prefix = value > 0 ? "+" : "";
  return `${VERTEX_COIN} ${prefix}${value} VP`;
}

/** Thumbnail + purple tint for economy embeds. */
export function economyEmbedStyle(extra = {}) {
  return {
    thumbnail: { url: VERTEX_COIN_IMAGE },
    ...extra,
  };
}
