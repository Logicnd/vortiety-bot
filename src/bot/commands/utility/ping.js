import { SlashCommandBuilder } from "discord.js";
import { fetchV07Health } from "../../utils/vortex07Api.js";
import {
  vortexEmbed,
  VORTEX_SUCCESS,
  VORTEX_ERROR,
  ICONS,
  BRAND_THUMB,
} from "../../utils/brand.js";
import { withCommand } from "../../utils/commandKit.js";
import {
  latencyBar,
  loadingEmbed,
  runRevealSequence,
  sleep,
  spinnerFrame,
  v07StatusLine,
} from "../../utils/flair.js";
import config from "../../../config.js";
import { getAllSessions } from "../../../utils/sessionStorage.js";

export const data = new SlashCommandBuilder()
  .setName("ping")
  .setDescription("Bot latency and service health");

export const execute = withCommand(
  "ping",
  async (interaction) => {
    await interaction.reply({
      embeds: [loadingEmbed(`${ICONS.ping} Pinging Discord`, 0)],
      fetchReply: true,
    });

    const revealSteps = [
      { embeds: [loadingEmbed(`${ICONS.ping} Measuring gateway`, 2)], content: null },
      { embeds: [loadingEmbed(`${ICONS.ping} Probing Vortex07`, 5)], content: null },
    ];

    await sleep(320);
    const latency = Date.now() - interaction.createdTimestamp;
    const apiLatency = Math.round(interaction.client.ws.ping);

    let v07Status = "Unknown";
    try {
      const health = await fetchV07Health();
      v07Status = health.ok === false ? "Degraded" : "Online";
    } catch {
      v07Status = "Unreachable";
    }

    const linkedSessions = getAllSessions().length;
    const healthy = v07Status === "Online";

    await runRevealSequence(interaction, revealSteps, {
      content: null,
      embeds: [
        vortexEmbed({
          title: `${ICONS.ping} Vortality status`,
          description: healthy
            ? "> All systems green — you're good to launch."
            : "> Something's off upstream. Core bot is still online.",
          color: healthy ? VORTEX_SUCCESS : VORTEX_ERROR,
          thumbnail: { url: BRAND_THUMB },
          fields: [
            { name: "Discord", value: latencyBar(latency), inline: true },
            { name: "Gateway", value: latencyBar(apiLatency, 300), inline: true },
            { name: "Vortex07 API", value: v07StatusLine(v07Status), inline: false },
            { name: "Local API", value: `\`127.0.0.1:${config.port}\``, inline: true },
            { name: "Linked sessions", value: `\`${linkedSessions}\` accounts`, inline: true },
            {
              name: "Pulse",
              value: `${spinnerFrame(Math.floor(Date.now() / 420))} Live at <t:${Math.floor(Date.now() / 1000)}:T>`,
              inline: true,
            },
          ],
        }),
      ],
    });
  },
  { defer: false },
);
