import { SlashCommandBuilder } from "discord.js";
import {
  callLocalApi,
  formatUptime,
  ownerEmbed,
  replyOwnerError,
  withOwnerCommand,
} from "../../utils/ownerKit.js";
import { replyEmbeds } from "../../utils/commandKit.js";
import config from "../../../config.js";

export const data = new SlashCommandBuilder()
  .setName("apistats")
  .setDescription("[Owner] Local Vortality API monitoring & uptime stats");

export const execute = withOwnerCommand("apistats", async (interaction) => {
  try {
    const [status, stats] = await Promise.all([
      callLocalApi("/api/monitoring/status"),
      callLocalApi("/api/monitoring/stats"),
    ]);

    if (status.status !== 200) {
      return replyOwnerError(interaction, "API unreachable", `Monitoring status HTTP ${status.status}`);
    }

    const s = status.data;
    const st = stats.data || {};

    const apiLines = Object.entries(s.apiStatus || {})
      .map(([name, row]) => `${row.online ? "🟢" : "🔴"} **${name}** · ${row.responseTime || 0}ms`)
      .join("\n");

    await replyEmbeds(interaction, [
      ownerEmbed({
        title: "Local API stats",
        description: apiLines || "_No API telemetry yet._",
        fields: [
          { name: "Port", value: String(config.port), inline: true },
          { name: "Uptime", value: formatUptime(s.uptime ?? st.uptime), inline: true },
          { name: "Success rate", value: `${st.successRate ?? 0}%`, inline: true },
          { name: "Total requests", value: String(st.totalRequests ?? s.totalRequests ?? 0), inline: true },
          { name: "Failed", value: String(st.failedRequests ?? s.failedRequests ?? 0), inline: true },
          { name: "Avg response", value: `${s.averageResponseTime ?? st.averageResponseTime ?? 0}ms`, inline: true },
        ],
      }),
    ]);
  } catch (error) {
    await replyOwnerError(interaction, "API stats failed", error.message);
  }
});
