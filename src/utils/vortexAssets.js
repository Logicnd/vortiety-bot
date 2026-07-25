const VORTEX_ORIGIN = "https://playvortex.io";

/** Public CDN URL Discord can embed (versioned paths currently 422 on playvortex). */
export function getGameThumbnailUrl(gameId, _thumbnailVersion = null) {
  return `${VORTEX_ORIGIN}/assets/thumbnails/${gameId}.png`;
}

export function getGamePlayUrl(gameId) {
  return `${VORTEX_ORIGIN}/play/${gameId}`;
}

export function formatGameName(name) {
  return String(name || "Untitled")
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}
