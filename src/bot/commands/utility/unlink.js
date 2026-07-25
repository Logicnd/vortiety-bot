import { SlashCommandBuilder } from "discord.js";
import {
  getLinkedAccount,
  getUserSession,
  removeUserSession,
} from "../../../utils/sessionStorage.js";
import { logoutVortexSession } from "../../../api/utils/vortexRequest.js";
import { successEmbed, errorEmbed } from "../../utils/brand.js";
import { replyEmbeds, withCommand } from "../../utils/commandKit.js";

export const data = new SlashCommandBuilder()
  .setName("unlink")
  .setDescription("Retired — clears any leftover playvortex session on disk");

export const execute = withCommand(
  "unlink",
  async (interaction) => {
    const linked = getLinkedAccount(interaction.user.id);
    const session = getUserSession(interaction.user.id);

    if (!linked?.username && !session) {
      return replyEmbeds(interaction, [
        errorEmbed(
          "Nothing to clear",
          "No leftover session on disk. `/link` codes are retired — use Vortex07 extension settings instead.",
        ),
      ], { ephemeral: true });
    }

    const username = linked?.username || "session";
    if (session?.session) {
      await logoutVortexSession(session.session).catch(() => {});
    }
    removeUserSession(interaction.user.id);

    await replyEmbeds(interaction, [
      successEmbed(
        "Cleared",
        `Removed leftover **${username}** session data. Discord link codes stay retired.`,
      ),
    ], { ephemeral: true });
  },
);
