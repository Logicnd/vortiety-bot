import { SlashCommandBuilder } from "discord.js";
import { validateStoredSessions } from "../../../utils/sessionStorage.js";
import { validateVortexSession } from "../../../api/utils/vortexRequest.js";
import {
  ownerEmbed,
  withOwnerCommand,
} from "../../utils/ownerKit.js";
import { replyEmbeds } from "../../utils/commandKit.js";

export const data = new SlashCommandBuilder()
  .setName("syncsessions")
  .setDescription("[Owner] Re-validate all stored playvortex sessions via live API");

export const execute = withOwnerCommand("syncsessions", async (interaction) => {
  const result = await validateStoredSessions(validateVortexSession);

  await replyEmbeds(interaction, [
    ownerEmbed({
      title: "Session sync complete",
      fields: [
        { name: "Checked", value: String(result.checked), inline: true },
        { name: "Valid", value: String(result.valid), inline: true },
        { name: "Expired (purged)", value: String(result.expired), inline: true },
        { name: "Linked accounts", value: String(result.linked), inline: true },
      ],
    }),
  ]);
});
