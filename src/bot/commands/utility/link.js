import { SlashCommandBuilder } from "discord.js";
import { replyEmbeds, withCommand } from "../../utils/commandKit.js";

export const data = new SlashCommandBuilder()
  .setName("link")
  .setDescription("Retired — Discord↔playvortex link codes are scrapped");

export const execute = withCommand(
  "link",
  async (interaction) => {
    await replyEmbeds(
      interaction,
      [
        {
          color: 0x5c4a9e,
          title: "/link retired",
          description: [
            "Discord account **link codes are scrapped**.",
            "",
            "Use the **Vortex07** extension settings on [playvortex.io](https://playvortex.io) for session stuff.",
            "In Discord, talk to **Vortality** normally — it scans the server (roles, channels, members, chat memory) instead of handing out auth codes.",
            "",
            "Need help with the extension? Use `/help` or ask in the help channel.",
          ].join("\n"),
          footer: { text: "Vortality · Vortex07" },
        },
      ],
      { ephemeral: true },
    );
  },
);
