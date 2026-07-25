import dotenv from "dotenv";
dotenv.config();

export default {
  token: process.env.DISCORD_TOKEN,
  clientId: process.env.CLIENT_ID,
  port: process.env.PORT || 3210,
  apiKey: process.env.API_KEY || "your-secret-api-key",
  publicUrl: process.env.PUBLIC_URL || `http://localhost:${process.env.PORT || 3210}`,
  vortexUrl: process.env.VORTEX_URL || "https://playvortex.io",
  // Social/rep API (likes/forum/DM) — not used for VP
  vortex07ApiUrl: process.env.VORTEX07_API_URL || "https://vortex07-api.vercel.app",
  // Public VP ledger (separate Vercel + Upstash — never forum Redis)
  vortietyEconomyUrl:
    process.env.VORTIETY_ECONOMY_URL || "https://vortiety-economy.vercel.app",
  // auto = cloud then local fallback · cloud = cloud only · local = file ledger only
  economyMode: process.env.ECONOMY_MODE || "auto",
  // Must match ECONOMY_SECRET on the vortiety-economy Vercel project
  economySecret:
    process.env.ECONOMY_SECRET ||
    process.env.VORTEX07_VOTE_SECRET ||
    "vortex07-vote-hmac-v2-5-0-playvortex",

  discordInvite: process.env.DISCORD_INVITE || "https://discord.gg/bVq4fTeDVS",
  welcomeChannelId: process.env.WELCOME_CHANNEL_ID || "",
  commandsChannelId: process.env.COMMANDS_CHANNEL_ID || "",
  updatesChannelId: process.env.UPDATES_CHANNEL_ID || "1519313239056453713",
  updatesWebhookUrl: process.env.UPDATES_WEBHOOK_URL || process.env.WEBHOOK_URL || "",
  vortexLookupSession: process.env.VORTEX_LOOKUP_SESSION || "",
  sessionSecret: process.env.SESSION_SECRET || process.env.API_KEY || "vortex-secret-key-2024",
  ownerIds: process.env.OWNER_IDS ? process.env.OWNER_IDS.split(",").map(id => id.trim()) : [],
  adminIds: (process.env.ADMIN_IDS || process.env.ADMINS || "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean),
  datastoreName: process.env.DATASTORE_NAME || "economy",
  vertexCoinUrl:
    process.env.VERTEX_COIN_URL ||
    "https://vortex07.vercel.app/VertexCoin.png",
  /** Fallback when serving from bot local API: {PUBLIC_URL}/api/images/vertex-coin */
  emojis: {
    vertexCoin:
      process.env.VERTEX_COIN_EMOJI || "<:VortexCoin:1524765064106868948>",
  },
};
