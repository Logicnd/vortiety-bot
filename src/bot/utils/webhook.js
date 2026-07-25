import fetch from "node-fetch";
import { logger } from "../../utils/logger.js";
import { buildExtensionUpdateMessage } from "./brand.js";
import config from "../../config.js";

export async function sendWebhook(payload, webhookUrl = process.env.WEBHOOK_URL) {
  if (!webhookUrl) {
    logger.error("WEBHOOK_URL environment variable is not set");
    return false;
  }

  try {
    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    return true;
  } catch (error) {
    logger.error("Failed to send webhook", error, {
      webhookUrl: webhookUrl.replace(/\/[^/]+$/, "/***"),
    });
    return false;
  }
}

export function buildExtensionUpdatePayload(version, changelog) {
  return buildExtensionUpdateMessage(version, changelog);
}

export async function sendUpdatesWebhook(payload) {
  const { postExtensionUpdate } = await import("./discordPoster.js");

  const versionMatch = payload?.content?.match(/v([\d.]+)/i);
  const version = versionMatch?.[1] || payload?.embeds?.[0]?.footer?.text?.replace(/Vortex07 v/i, "") || "?";
  const description = payload?.embeds?.[0]?.description || "";
  const message = description.replace(/^·\s?/gm, "").split("\n").join(" | ");

  try {
    if (config.updatesChannelId) {
      await postExtensionUpdate(version, message);
      return true;
    }
  } catch (error) {
    logger.warn("Bot channel post failed, falling back to webhook", error);
  }

  const url = config.updatesWebhookUrl;
  if (!url) {
    return sendWebhook(payload);
  }

  return sendWebhook(payload, url);
}
