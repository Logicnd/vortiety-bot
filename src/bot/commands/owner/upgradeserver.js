import { PermissionFlagsBits, SlashCommandBuilder } from "discord.js";
import { replyEmbeds } from "../../utils/commandKit.js";
import {
  ownerSuccessEmbed,
  replyOwnerError,
  withOwnerCommand,
} from "../../utils/ownerKit.js";
import { FROZEN_CATEGORY_ID, KNOWN_CHANNELS, KNOWN_ROLES } from "../../lib/guild-snapshot.js";
import { UPGRADE_PHASES } from "../../lib/server-upgrade-plan.js";
import { formatUpgradeSummary, runServerUpgrade } from "../../lib/run-server-upgrade.js";

export const data = new SlashCommandBuilder()
  .setName("upgradeserver")
  .setDescription("[Owner] Edit-only polish — role colours, topics, pins. VORTEX category frozen.")
  .setDMPermission(false)
  .addBooleanOption((option) =>
    option
      .setName("repin")
      .setDescription("Post fresh pins in non-frozen channels (default: false)")
      .setRequired(false),
  );

export const execute = withOwnerCommand("upgradeserver", async (interaction) => {
  if (!interaction.guild) {
    return replyOwnerError(interaction, "Guild only", "Run this in Vortiety.");
  }

  const me = interaction.guild.members.me;
  const needed = [PermissionFlagsBits.ManageRoles, PermissionFlagsBits.ManageChannels];
  const missing = needed.filter((bit) => !me?.permissions.has(bit));
  if (missing.length) {
    return replyOwnerError(
      interaction,
      "Missing permissions",
      "Need **Manage Roles** and **Manage Channels**. Move the Bot role up if needed.",
    );
  }

  const repin = interaction.options.getBoolean("repin") ?? false;
  const started = Date.now();
  let lastLabel = "Locking VORTEX frozen zone…";
  const steps = [];

  const pushStep = (label) => {
    lastLabel = label.replace(/\*\*/g, "");
    steps.push(lastLabel);
    if (steps.length > 10) steps.shift();
  };

  const editProgress = async () => {
    const elapsed = Math.round((Date.now() - started) / 1000);
    const body = [
      "```fix",
      "╔══════════════════════════════════════╗",
      "║  VORTIETY EDIT-ONLY PASS             ║",
      "║  VORTEX CATEGORY = DO NOT TOUCH      ║",
      "╚══════════════════════════════════════╝",
      "```",
      `Frozen category: \`${FROZEN_CATEGORY_ID}\``,
      `Runtime: **${elapsed}s** · **${UPGRADE_PHASES.length}** phases · **no** create/delete/rename`,
      "",
      `▶ ${lastLabel}`,
      "",
      steps.length ? steps.map((row) => `▸ ${row}`).join("\n") : "_Working…_",
    ].join("\n");

    await interaction.editReply({ content: body.slice(0, 1900), embeds: [] }).catch(() => {});
  };

  await editProgress();
  const progressTimer = setInterval(() => {
    void editProgress();
  }, 4000);

  try {
    const summary = await runServerUpgrade(interaction.guild, {
      repin,
      touchPerms: false,
      onProgress: async (label) => {
        pushStep(label);
        await editProgress();
      },
    });

    clearInterval(progressTimer);

    const elapsed = Math.round((Date.now() - started) / 1000);
    const fields = [
      { name: "Mode", value: "Edit-only", inline: true },
      { name: "VORTEX skipped", value: String(summary.frozen.skipped), inline: true },
      { name: "Roles styled", value: String(summary.roles.styled), inline: true },
      { name: "Channels touched", value: String(summary.channels.touched), inline: true },
      { name: "Runtime", value: `${elapsed}s`, inline: true },
    ];

    fields.push({
      name: "Frozen VORTEX channels",
      value: [
        `\`1518173775068139650\` ・devlog`,
        `\`1518536526969962506\` ・progress`,
        `\`1517286649506304170\` ・announcements`,
      ].join("\n"),
    });

    fields.push({
      name: "Update .env",
      value: [
        `\`WELCOME_CHANNEL_ID=${KNOWN_CHANNELS["start-here"]}\``,
        `\`COMMANDS_CHANNEL_ID=${KNOWN_CHANNELS.commands}\``,
        `\`UPDATES_CHANNEL_ID=${KNOWN_CHANNELS.updates}\``,
      ].join("\n"),
    });

    fields.push({
      name: "Role IDs",
      value: Object.entries(KNOWN_ROLES)
        .slice(0, 4)
        .map(([k, id]) => `${k}: \`${id}\``)
        .join("\n"),
    });

    if (summary.errors.length) {
      fields.push({
        name: "Notes",
        value: `${summary.errors.length} non-fatal — see logs`,
      });
    }

    await replyEmbeds(interaction, [
      ownerSuccessEmbed(
        "Edit-only upgrade complete",
        formatUpgradeSummary(summary, elapsed),
        { fields },
      ),
    ]);
  } catch (error) {
    clearInterval(progressTimer);
    await replyOwnerError(interaction, "Upgrade failed", error.message || "Unknown error");
  }
});
