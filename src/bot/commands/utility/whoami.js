import { SlashCommandBuilder } from "discord.js";
import { getLinkContextAsync } from "../../utils/linkGate.js";
import { fetchV07Reputation, fetchV07Status, fetchV07ProfileViews } from "../../utils/vortex07Api.js";
import { successEmbed, errorEmbed, vortexEmbed } from "../../utils/brand.js";
import { replyEmbeds, withCommand } from "../../utils/commandKit.js";
import config from "../../../config.js";

export const data = new SlashCommandBuilder()
  .setName("whoami")
  .setDescription("Your Discord ↔ playvortex link status and Vortex07 stats");

export const execute = withCommand(
  "whoami",
  async (interaction) => {
    const { linked, session, actorUserId } = await getLinkContextAsync(interaction.user.id);

    if (!linked?.username) {
      return replyEmbeds(interaction, [
        errorEmbed(
          "Not linked",
          "Run `/link` and finish in Vortex07 Settings on playvortex.io.",
        ),
      ]);
    }

    const fields = [
      {
        name: "playvortex",
        value: `**${linked.username}** (ID ${linked.vortexUserId ?? actorUserId ?? "—"})`,
        inline: false,
      },
      {
        name: "Bot session",
        value: session?.session ? "Active" : "Expired — press **Sync now** in extension settings",
        inline: true,
      },
      {
        name: "Linked since",
        value: linked.createdAt
          ? `<t:${Math.floor(new Date(linked.createdAt).getTime() / 1000)}:R>`
          : "—",
        inline: true,
      },
    ];

    if (actorUserId) {
      try {
        const [rep, statusRow, views] = await Promise.all([
          fetchV07Reputation(actorUserId, actorUserId),
          fetchV07Status(actorUserId).catch(() => ({ status: "" })),
          fetchV07ProfileViews(actorUserId).catch(() => ({ count: null })),
        ]);

        fields.push(
          {
            name: "Reputation",
            value: String(rep.count ?? 0),
            inline: true,
          },
          {
            name: "Profile views",
            value: views.count != null ? String(views.count) : "—",
            inline: true,
          },
        );

        const statusText = String(statusRow.status || "").trim();
        if (statusText) {
          fields.push({ name: "Status line", value: statusText.slice(0, 256) });
        }
      } catch {
        fields.push({
          name: "Vortex07 stats",
          value: "Could not load right now",
        });
      }
    }

    const profileUrl = actorUserId
      ? `${config.vortexUrl}/users/${actorUserId}/profile`
      : `${config.vortexUrl}/profile/${encodeURIComponent(linked.username)}`;

    const embed = session?.session
      ? successEmbed("Your linked account", `[Open playvortex profile](${profileUrl})`, {
          url: profileUrl,
          fields,
        })
      : vortexEmbed({
          title: "Your linked account",
          url: profileUrl,
          description: `[Open playvortex profile](${profileUrl})`,
          fields,
          color: 0xc42b1c,
        });

    await replyEmbeds(interaction, [embed]);
  },
);
