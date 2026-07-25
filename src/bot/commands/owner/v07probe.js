import { SlashCommandBuilder } from "discord.js";
import { fetchVortex07Leaderboard } from "../../utils/vortexApi.js";
import {
  fetchV07Activity,
  fetchV07GameVotes,
  fetchV07Health,
  fetchV07ForumThreads,
} from "../../utils/vortex07Api.js";
import config from "../../../config.js";
import {
  ownerEmbed,
  withOwnerCommand,
} from "../../utils/ownerKit.js";
import { replyEmbeds } from "../../utils/commandKit.js";

export const data = new SlashCommandBuilder()
  .setName("v07probe")
  .setDescription("[Owner] Probe Vortex07 cloud API endpoints");

async function probe(name, fn) {
  const start = Date.now();
  try {
    await fn();
    return { name, ok: true, ms: Date.now() - start };
  } catch (error) {
    return { name, ok: false, ms: Date.now() - start, error: error.message };
  }
}

export const execute = withOwnerCommand("v07probe", async (interaction) => {
  const results = await Promise.all([
    probe("health", () => fetchV07Health()),
    probe("leaderboard", () => fetchVortex07Leaderboard(3)),
    probe("activity", () => fetchV07Activity(3)),
    probe("forum", () => fetchV07ForumThreads("general", 3)),
    probe("game-votes", () => fetchV07GameVotes(1)),
  ]);

  const lines = results.map((row) => {
    const icon = row.ok ? "🟢" : "🔴";
    const detail = row.ok ? `${row.ms}ms` : row.error?.slice(0, 60) || "failed";
    return `${icon} **${row.name}** · ${detail}`;
  });

  const allOk = results.every((row) => row.ok);

  await replyEmbeds(interaction, [
    ownerEmbed({
      title: allOk ? "Vortex07 API — all green" : "Vortex07 API — degraded",
      description: lines.join("\n"),
      fields: [
        {
          name: "Base URL",
          value: config.vortex07ApiUrl || "https://vortex07.vercel.app/api",
        },
      ],
      color: allOk ? 0x2d8a2d : 0xc42b1c,
    }),
  ]);
});
