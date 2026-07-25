import {
  Client,
  GatewayIntentBits,
  REST,
  Routes,
  Collection,
  Events,
} from "discord.js";
import { readdirSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath, pathToFileURL } from "url";

import config from "../config.js";
import { logger } from "../utils/logger.js";
import { getAllSessions } from "../utils/sessionStorage.js";
import { errorEmbed } from "./utils/brand.js";
import { buildWelcomeEmbed, startPresenceRotation } from "./utils/flair.js";
import { registerServerFlavor } from "./utils/serverFlavor.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const commandsRoot = join(__dirname, "commands");

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

client.commands = new Collection();

/**
 * Validate required bot configuration before startup.
 */
function validateConfig() {
  const missing = [];

  if (!config.token) missing.push("DISCORD_TOKEN");
  if (!config.clientId) missing.push("CLIENT_ID");

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variable(s): ${missing.join(", ")}`
    );
  }
}

/**
 * Load all slash commands from src/bot/commands/** folders.
 */
async function loadCommands() {
  client.commands.clear();
  const slashCommands = [];
  const categories = readdirSync(commandsRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);

  for (const category of categories) {
    const categoryPath = join(commandsRoot, category);
    const commandFiles = readdirSync(categoryPath).filter((file) =>
      file.endsWith(".js")
    );

    for (const file of commandFiles) {
      const filePath = join(categoryPath, file);
      const fileUrl = pathToFileURL(filePath).href;

      try {
        const command = await import(fileUrl);

        if (!command.data || !command.execute) {
          logger.warn(`Skipping invalid command file: ${category}/${file}`);
          continue;
        }

        const commandName = command.data.name;

        client.commands.set(commandName, command);
        slashCommands.push(command.data.toJSON());

        logger.info(`Loaded command: /${commandName}`);
      } catch (error) {
        logger.error(`Failed to load command file: ${category}/${file}`, error);
      }
    }
  }

  return slashCommands;
}

/**
 * Register slash commands globally.
 */
async function registerCommands() {
  const slashCommands = await loadCommands();

  const rest = new REST({ version: "10" }).setToken(config.token);

  logger.log("BOT", "Registering commands...");

  await rest.put(Routes.applicationCommands(config.clientId), {
    body: slashCommands,
  });

  logger.log("BOT", `Commands registered ✅ (${slashCommands.length})`);
  return slashCommands;
}

/**
 * Handle slash command execution.
 */
async function handleChatInputCommand(interaction) {
  const command = client.commands.get(interaction.commandName);

  if (!command) {
    logger.warn(`Unknown command received: /${interaction.commandName}`);

    if (!interaction.replied && !interaction.deferred) {
      await interaction.reply({
        embeds: [errorEmbed("Unknown command", "That command is not available.")],
      }).catch(() => {});
    }

    return;
  }

  try {
    logger.command(
      interaction.user.id,
      interaction.commandName,
      interaction.guildId
    );

    await command.execute(interaction);
  } catch (error) {
    logger.error("Command execution failed", error, {
      commandName: interaction.commandName,
      userId: interaction.user.id,
      guildId: interaction.guildId,
    });

    const errorMessage = {
      embeds: [errorEmbed("Command error", "Something went wrong running that command.")],
    };

    if (interaction.deferred || interaction.replied) {
      await interaction.followUp(errorMessage).catch(() => {});
    } else {
      await interaction.reply(errorMessage).catch(() => {});
    }
  }
}

/**
 * Handle autocomplete interactions if commands implement them.
 */
async function handleAutocomplete(interaction) {
  const command = client.commands.get(interaction.commandName);

  if (!command?.autocomplete) return;

  try {
    await command.autocomplete(interaction);
  } catch (error) {
    logger.error("Autocomplete handler failed", error, {
      commandName: interaction.commandName,
      userId: interaction.user.id,
      guildId: interaction.guildId,
    });
  }
}

/**
 * Attach all client event listeners.
 */
function registerEventHandlers() {
  client.once(Events.ClientReady, (readyClient) => {
    logger.log("BOT", `Logged in as ${readyClient.user.tag}`);

    startPresenceRotation(readyClient, () => ({
      linkedSessions: getAllSessions().length,
      guildCount: readyClient.guilds.cache.size,
    }));
  });

  client.on(Events.InteractionCreate, async (interaction) => {
    if (interaction.isChatInputCommand()) {
      await handleChatInputCommand(interaction);
      return;
    }

    if (interaction.isModalSubmit()) {
      for (const command of client.commands.values()) {
        if (typeof command.handleModal === "function") {
          try {
            const handled = await command.handleModal(interaction);
            if (handled) {
              return;
            }
          } catch (error) {
            logger.error("Modal handler failed", error, {
              customId: interaction.customId,
              userId: interaction.user.id,
            });

            const errorMessage = {
              embeds: [errorEmbed("Form error", "An error occurred while processing that form.")],
            };

            if (interaction.deferred || interaction.replied) {
              await interaction.followUp(errorMessage).catch(() => {});
            } else {
              await interaction.reply(errorMessage).catch(() => {});
            }

            return;
          }
        }
      }

      return;
    }

    if (interaction.isAutocomplete()) {
      await handleAutocomplete(interaction);
    }
  });

  client.on(Events.Error, (error) => {
    logger.error("Discord client error", error);
  });

  client.on(Events.Warn, (warning) => {
    logger.warn(`Discord client warning: ${warning}`);
  });

  client.on(Events.ShardDisconnect, (event, shardId) => {
    logger.warn(`Shard ${shardId} disconnected`, {
      code: event.code,
      reason: event.reason,
    });
  });

  client.on(Events.ShardReconnecting, (shardId) => {
    logger.warn(`Shard ${shardId} reconnecting...`);
  });

  client.on(Events.ShardReady, (shardId) => {
    logger.success(`Shard ${shardId} is ready`);
  });

  client.on(Events.GuildMemberAdd, async (member) => {
    if (config.welcomeChannelId) {
      const channel = await member.guild.channels
        .fetch(config.welcomeChannelId)
        .catch(() => null);

      if (channel?.isTextBased()) {
        await channel
          .send({
            embeds: [buildWelcomeEmbed(member)],
          })
          .catch((error) => {
            logger.warn("Failed to send welcome channel message", error);
          });
      }
    }
  });

  registerServerFlavor(client);
}

/**
 * Start and authenticate the Discord bot.
 */
async function login() {
  validateConfig();
  registerEventHandlers();
  await registerCommands();
  await client.login(config.token);
}

export { client, login, deploySlashCommands };

async function deploySlashCommands() {
  validateConfig();
  return (await registerCommands()).length;
}
