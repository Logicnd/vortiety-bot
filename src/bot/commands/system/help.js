import {
  SlashCommandBuilder,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  MessageFlags,
} from "discord.js";
import { readdirSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { vortexEmbed, LINKS, ICONS, BRAND_THUMB } from "../../utils/brand.js";
import { HELP_CATEGORIES, loadingEmbed, runWithLoadingFrames } from "../../utils/flair.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const commandsPath = join(__dirname, "..");

export const data = new SlashCommandBuilder()
  .setName("help")
  .setDescription("Browse all Vortality commands with descriptions");

function formatCategoryName(name) {
  const meta = HELP_CATEGORIES[name];
  if (meta) return `${meta.emoji} ${meta.label}`;
  return name.charAt(0).toUpperCase() + name.slice(1);
}

export async function execute(interaction) {
  await interaction.deferReply();
  await interaction.editReply({
    embeds: [loadingEmbed(`${ICONS.help} Building command deck`)],
  });

  const categories = readdirSync(commandsPath, { withFileTypes: true })
    .filter((dirent) => dirent.isDirectory())
    .map((dirent) => dirent.name);

  const categoryCommands = {};

  await runWithLoadingFrames(
    interaction,
    `${ICONS.help} Building command deck`,
    async () => {
      for (const category of categories) {
        const categoryPath = join(commandsPath, category);
        const commandFiles = readdirSync(categoryPath).filter((file) => file.endsWith(".js"));
        categoryCommands[category] = commandFiles.map((file) => file.replace(".js", ""));
      }
      await new Promise((resolve) => setTimeout(resolve, 480));
    },
    { intervalMs: 360 },
  );

  const selectMenu = new StringSelectMenuBuilder()
    .setCustomId("help_category_select")
    .setPlaceholder("Pick a category — full command list inside")
    .addOptions(
      categories.map((category) => {
        const meta = HELP_CATEGORIES[category];
        return {
          label: meta?.label || formatCategoryName(category),
          value: category,
          emoji: meta?.emoji,
          description: (meta?.blurb || category).slice(0, 100),
        };
      }),
    );

  const row = new ActionRowBuilder().addComponents(selectMenu);

  const totalCommands = Object.values(categoryCommands).reduce((sum, list) => sum + list.length, 0);

  const initialEmbed = vortexEmbed({
    title: `${ICONS.help} Vortality command guide`,
    description: [
      `**${totalCommands} commands** wired for Vortex07, playvortex.io, and your server.`,
      "",
      `🎮 **Games** · 💜 **Economy** · 🌀 **Vortex07** · 🔗 **Utility** · 🛡️ **Mod** · 👑 **Owner**`,
      "",
      `· [playvortex.io](${LINKS.playvortex}) · [Discord](${LINKS.discord}) · [Wiki](${LINKS.wiki})`,
      "",
      "**Quick start:** `/economy daily` for VP · `/economy bind` to show balance in Vortex07",
      "",
      "_Pick a category below — descriptions for every slash command._",
    ].join("\n"),
    thumbnail: { url: BRAND_THUMB },
  });

  const message = await interaction.editReply({
    embeds: [initialEmbed],
    components: [row],
    fetchReply: true,
  });

  const collector = message.createMessageComponentCollector({ time: 120_000 });

  collector.on("collect", async (menuInteraction) => {
    if (menuInteraction.user.id !== interaction.user.id) {
      await menuInteraction.reply({
        content: "🚫 This menu isn't yours — run `/help` for your own deck.",
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const selectedCategory = menuInteraction.values[0];
    const commands = categoryCommands[selectedCategory] || [];
    const meta = HELP_CATEGORIES[selectedCategory];

    const lines = commands
      .map((cmd) => {
        const command = interaction.client.commands.get(cmd);
        const description = command?.data?.description || "No description";
        return `${meta?.emoji || "▸"} **/${cmd}** — ${description}`;
      })
      .join("\n");

    const categoryEmbed = vortexEmbed({
      title: `${formatCategoryName(selectedCategory)} commands`,
      description: lines || "_No commands in this category._",
      thumbnail: { url: BRAND_THUMB },
    });

    await menuInteraction.update({ embeds: [categoryEmbed], components: [row] });
  });

  collector.on("end", async () => {
    await message.edit({ components: [] }).catch(() => {});
  });
}
