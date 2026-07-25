/** Vortality / Vortex07 shared Discord branding */

export const VORTEX_PURPLE = 0x5c4a9e;
export const VORTEX_GOLD = 0xc9a227;
export const VORTEX_ERROR = 0xc42b1c;
export const VORTEX_SUCCESS = 0x2d8a2d;
export const VORTEX_MOD = 0x7b5ea7;
export const VORTEX_GAME = 0x4a7c59;

export const LINKS = {
  playvortex: "https://playvortex.io",
  discord: "https://discord.gg/bVq4fTeDVS",
  vortex07Api: "https://vortex07.vercel.app/api",
  wiki: "https://playvortex.wiki/",
};

export const FOOTER = "Vortality · Vortex07";
export const FOOTER_MOD = "Vortality · Moderation";
export const FOOTER_GAME = "Vortality · Games";

export const ICONS = {
  brand: "⚡",
  success: "✅",
  error: "⛔",
  info: "💜",
  mod: "🛡️",
  game: "🎮",
  owner: "👑",
  link: "🔗",
  ping: "📡",
  help: "📖",
  vortex: "🌀",
  welcome: "👋",
};

export const BRAND_AUTHOR = {
  name: "Vortality",
  iconURL: "https://playvortex.io/favicon.ico",
};

export const BRAND_THUMB = "https://playvortex.io/favicon.ico";

function hasLeadingEmoji(text) {
  return /^[\p{Extended_Pictographic}\u2600-\u27BF]/u.test(String(text || "").trim());
}

export function prefixTitle(icon, title) {
  if (!title || hasLeadingEmoji(title)) return title;
  return `${icon} ${title}`;
}

export function vortexEmbed(partial = {}) {
  const { author, ...rest } = partial;
  return {
    color: VORTEX_PURPLE,
    footer: { text: FOOTER },
    timestamp: new Date().toISOString(),
    ...rest,
    ...(author ? { author } : {}),
  };
}

export function errorEmbed(title, description, extra = {}) {
  return vortexEmbed({
    title: prefixTitle(ICONS.error, title),
    description,
    color: VORTEX_ERROR,
    ...extra,
  });
}

export function successEmbed(title, description, extra = {}) {
  return vortexEmbed({
    title: prefixTitle(ICONS.success, title),
    description,
    color: VORTEX_SUCCESS,
    ...extra,
  });
}

export function infoEmbed(title, description, extra = {}) {
  return vortexEmbed({
    title: prefixTitle(ICONS.info, title),
    description,
    ...extra,
  });
}

export function modEmbed(title, description, extra = {}) {
  return {
    color: VORTEX_MOD,
    title: prefixTitle(ICONS.mod, title),
    description,
    footer: { text: FOOTER_MOD },
    timestamp: new Date().toISOString(),
    ...extra,
  };
}

export function modErrorEmbed(title, description, extra = {}) {
  return modEmbed(title, description, { color: VORTEX_ERROR, ...extra });
}

export function modSuccessEmbed(title, description, extra = {}) {
  return modEmbed(title, description, { color: VORTEX_SUCCESS, ...extra });
}

export function gameEmbed(partial = {}) {
  return {
    color: VORTEX_GAME,
    footer: { text: FOOTER_GAME },
    timestamp: new Date().toISOString(),
    ...partial,
  };
}

export function formatChangelogLines(message) {
  return String(message || "")
    .split("|")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => `· ${part}`)
    .join("\n");
}

export function buildExtensionUpdateMessage(version, message) {
  const changelog = formatChangelogLines(message);
  const versionLabel = String(version || "?").trim();

  return {
    content: `🚀 **Vortex07 v${versionLabel}** — fresh build in the wild`,
    embeds: [
      vortexEmbed({
        title: "What's new",
        description: changelog || `· ${message || "Update available."}`,
        color: VORTEX_PURPLE,
        thumbnail: { url: BRAND_THUMB },
        fields: [
          {
            name: "Links",
            value: `[playvortex.io](${LINKS.playvortex}) · [Discord](${LINKS.discord})`,
          },
        ],
      }),
    ],
  };
}
