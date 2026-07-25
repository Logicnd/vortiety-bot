import { SlashCommandBuilder } from "discord.js";
import { logoutVortexSession } from "../../../api/utils/vortexRequest.js";
import {
  getLinkedAccount,
  getUserSession,
  removeUserSession,
} from "../../../utils/sessionStorage.js";
import {
  replyOwnerError,
  replyOwnerSuccess,
  withOwnerCommand,
} from "../../utils/ownerKit.js";

export const data = new SlashCommandBuilder()
  .setName("unlinkuser")
  .setDescription("[Owner] Force-unlink any Discord user's playvortex account")
  .addUserOption((option) =>
    option.setName("user").setDescription("Discord user to unlink").setRequired(true),
  )
  .addStringOption((option) =>
    option.setName("reason").setDescription("Audit reason").setRequired(false),
  );

export const execute = withOwnerCommand("unlinkuser", async (interaction) => {
  const target = interaction.options.getUser("user", true);
  const reason = interaction.options.getString("reason") || "Owner force-unlink";

  const linked = getLinkedAccount(target.id);
  if (!linked?.username) {
    return replyOwnerError(interaction, "Not linked", "That user has nothing to unlink.");
  }

  const session = getUserSession(target.id);
  if (session?.session) {
    await logoutVortexSession(session.session).catch(() => {});
  }

  removeUserSession(target.id);

  await replyOwnerSuccess(interaction, "Force unlinked", [
    { name: "User", value: `${target.tag} (\`${target.id}\`)`, inline: true },
    { name: "Was linked as", value: linked.username, inline: true },
    { name: "Owner", value: `<@${interaction.user.id}>`, inline: true },
    { name: "Reason", value: reason },
  ]);
});
