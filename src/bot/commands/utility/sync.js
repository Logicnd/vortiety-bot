import { SlashCommandBuilder } from "discord.js";
import { replyEmbeds, withCommand } from "../../utils/commandKit.js";

export const data = new SlashCommandBuilder()
  .setName("sync")
  .setDescription("Retired — Discord link sync is scrapped");

export const execute = withCommand(
  "sync",
  async (interaction) => {
    await replyEmbeds(
      interaction,
      [
        {
          color: 0x5c4a9e,
          title: "/sync retired",
          description: [
            "Discord↔playvortex **link sync is scrapped** with `/link`.",
            "Use **Vortex07** extension settings on playvortex.io for session refresh.",
            "Ask **Vortality** in chat for server memory / role / channel IDs.",
          ].join("\n"),
          footer: { text: "Vortality · Vortex07" },
        },
      ],
      { ephemeral: true },
    );
  },
);
