import { client } from "../client.js";
import config from "../../config.js";
import { logger } from "../../utils/logger.js";
import { buildExtensionUpdateMessage } from "./brand.js";

export { formatChangelogLines, buildExtensionUpdateMessage } from "./brand.js";

export async function postExtensionUpdate(version, message) {
  const channelId = config.updatesChannelId;

  if (!channelId) {
    throw new Error("UPDATES_CHANNEL_ID is not configured");
  }

  if (!client.isReady()) {
    throw new Error("Discord bot is not ready yet");
  }

  const channel = await client.channels.fetch(channelId).catch(() => null);

  if (!channel?.isTextBased()) {
    throw new Error(`Updates channel not found or not text-based: ${channelId}`);
  }

  const payload = buildExtensionUpdateMessage(version, message);
  await channel.send(payload);

  logger.log("BOT", `Posted extension update v${version} to #${channel.name || channelId}`);
  return true;
}
