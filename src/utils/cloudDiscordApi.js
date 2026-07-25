import fetch from "node-fetch";
import config from "../config.js";

function cloudBase() {
  return String(config.vortex07ApiUrl || "https://vortex07.vercel.app/api").replace(/\/$/, "");
}

function cloudHeaders() {
  return {
    "Content-Type": "application/json",
    "x-api-key": config.apiKey,
  };
}

export async function cloudStartDiscordLink(discordUserId, discordTag = null) {
  const response = await fetch(`${cloudBase()}/discord/link/start`, {
    method: "POST",
    headers: cloudHeaders(),
    body: JSON.stringify({ discordUserId, discordTag }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Cloud link start failed (HTTP ${response.status})`);
  }

  return {
    code: data.code,
    expiresAt: data.expiresAt,
    expiresInMinutes: data.expiresInMinutes,
  };
}

export async function cloudFetchSessionBundle(discordUserId) {
  const response = await fetch(
    `${cloudBase()}/discord/session?discordUserId=${encodeURIComponent(discordUserId)}`,
    {
      headers: cloudHeaders(),
    },
  );

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    return null;
  }

  return data;
}
