import { SlashCommandBuilder } from "discord.js";
import { vortexEmbed, LINKS } from "../../utils/brand.js";
import { replyEmbeds, withCommand } from "../../utils/commandKit.js";

export const data = new SlashCommandBuilder()
  .setName("extension")
  .setDescription("Info about the Vortex07 Chrome extension");

export const execute = withCommand(
  "extension",
  async (interaction) => {
    await replyEmbeds(interaction, [
      vortexEmbed({
        title: "Vortex07",
        description:
          "A Chrome extension that upgrades [playvortex.io](https://playvortex.io) with retro UI, community features, and quality-of-life tools.",
        fields: [
          {
            name: "Features",
            value: [
              "· Retro 2007-style UI on profiles, search & navigation",
              "· Reputation system with weekly leaderboard",
              "· Game ratings & comments",
              "· Forum, guestbook & DMs overlay",
              "· Player hover cards & social tier badges",
              "· In-page settings panel",
            ].join("\n"),
          },
          {
            name: "Links",
            value: [
              `[playvortex.io](${LINKS.playvortex})`,
              `[Community Discord](${LINKS.discord})`,
              `[Wiki](${LINKS.wiki})`,
            ].join(" · "),
          },
          {
            name: "Bot commands",
            value: [
              "`/game` · `/player` · `/community` · `/profile`",
              "`/link` · `/sync` · `/whoami` · `/help`",
            ].join("\n"),
          },
        ],
      }),
    ]);
  },
  { defer: false },
);
