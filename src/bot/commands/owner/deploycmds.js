import { SlashCommandBuilder } from "discord.js";
import { deploySlashCommands } from "../../client.js";
import {
  replyOwnerError,
  replyOwnerSuccess,
  withOwnerCommand,
} from "../../utils/ownerKit.js";

export const data = new SlashCommandBuilder()
  .setName("deploycmds")
  .setDescription("[Owner] Re-register all slash commands with Discord");

export const execute = withOwnerCommand("deploycmds", async (interaction) => {
  try {
    const count = await deploySlashCommands();
    await replyOwnerSuccess(interaction, "Commands deployed", [
      { name: "Registered", value: String(count), inline: true },
      { name: "Scope", value: "Global", inline: true },
      { name: "Note", value: "Discord may take up to ~1 hour to propagate globally." },
    ]);
  } catch (error) {
    await replyOwnerError(interaction, "Deploy failed", error.message);
  }
});
