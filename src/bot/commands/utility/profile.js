import { SlashCommandBuilder } from "discord.js";
import { applyGate, requireLiveSession } from "../../utils/linkGate.js";
import { replyEmbeds, withCommand } from "../../utils/commandKit.js";
import {
  buildOverviewPayload,
  fetchLinkedProfile,
  isProfileHubInteraction,
  profileFriendsNextId,
  profileFriendsPrevId,
  profileMenuCustomId,
  renderProfileView,
} from "../../utils/profileHub.js";

export const data = new SlashCommandBuilder()
  .setName("profile")
  .setDescription("Your linked playvortex.io profile — overview, friends, requests & stats")
  .setDMPermission(false);

export const execute = withCommand("profile", async (interaction) => {
  const gate = await requireLiveSession(interaction);
  if (await applyGate(interaction, gate)) return;

  const profileResult = await fetchLinkedProfile(interaction, gate);
  if (!profileResult.ok) {
    return replyEmbeds(interaction, [profileResult.error]);
  }

  const ownerId = interaction.user.id;
  const state = {
    view: "overview",
    pageIndex: 0,
    friends: null,
    gate,
    profileState: profileResult,
  };

  const initial = await buildOverviewPayload(gate, profileResult, ownerId);
  const message = await interaction.editReply({
    ...initial,
    fetchReply: true,
  });

  const collector = message.createMessageComponentCollector({ time: 300_000 });

  collector.on("collect", async (componentInteraction) => {
    if (!isProfileHubInteraction(componentInteraction, ownerId)) return;

    if (componentInteraction.user.id !== ownerId) {
      await componentInteraction.reply({ content: "This profile menu isn't yours." });
      return;
    }

    if (componentInteraction.isStringSelectMenu()) {
      state.view = componentInteraction.values[0] || "overview";
      state.pageIndex = 0;
    } else if (componentInteraction.isButton()) {
      if (componentInteraction.customId === profileFriendsPrevId(ownerId)) {
        state.view = "friends";
        state.pageIndex = Math.max(0, state.pageIndex - 1);
      } else if (componentInteraction.customId === profileFriendsNextId(ownerId)) {
        state.view = "friends";
        const total = state.friends?.length ?? 1;
        state.pageIndex = Math.min(total - 1, state.pageIndex + 1);
      }
    }

    const rendered = await renderProfileView(componentInteraction, state, ownerId);
    if (!rendered.ok) {
      await componentInteraction.update({
        embeds: [rendered.error],
        files: [],
        components: [],
      });
      return;
    }

    await componentInteraction.update(rendered.payload);
  });

  collector.on("end", async () => {
    await message.edit({ components: [] }).catch(() => {});
  });
});
