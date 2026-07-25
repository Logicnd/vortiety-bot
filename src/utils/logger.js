import chalk from "chalk";
import gradient from "gradient-string";

/* ================================
   🎨 Gradient Definitions
================================ */

const gradients = {
  SYSTEM: gradient(["#00ff87", "#60efff"]),
  BOT: gradient(["#00c6ff", "#0072ff"]),
  API: gradient(["#ff00cc", "#333399"]),
  ERROR: gradient(["#ff416c", "#ff4b2b"]),
  WARN: gradient(["#f7971e", "#ffd200"]),
  SUCCESS: gradient(["#00ff87", "#60efff"]),
  COMMAND: gradient(["#43e97b", "#38f9d7"]),
};

/* ================================
   ⚙️ Config
================================ */

const isDev = process.env.NODE_ENV !== "production";

/* ================================
   🕒 Timestamp
================================ */

function getTimestamp() {
  const now = new Date();
  return chalk.gray(
    `${now.toLocaleDateString("en-GB")} ${now.toLocaleTimeString("en-GB")}`,
  );
}

/* ================================
   🔧 Format Helpers
================================ */

function formatDetails(details) {
  if (!details) return null;

  if (details instanceof Error) {
    return details.stack || details.message;
  }

  if (typeof details === "object") {
    try {
      return JSON.stringify(details, null, 2);
    } catch {
      return "[Unserializable Object]";
    }
  }

  return String(details);
}

/* ================================
   📝 Core Logger
================================ */

function write(level, message, details = null) {
  const timestamp = getTimestamp();
  const gradientFn = isDev ? gradients[level] : null;

  const label = gradientFn
    ? gradientFn(`[${level}]`)
    : chalk.white(`[${level}]`);

  console.log(`${timestamp} ${label} ${chalk.white(message)}`);

  const formatted = formatDetails(details);
  if (formatted) {
    console.log(`${chalk.gray("  └─")} ${chalk.dim(formatted)}`);
  }
}

/* ================================
   🚀 Public Logger API
================================ */

export const logger = {
  log(level, message, details = null) {
    write(level, message, details);
  },

  info(message, details = null) {
    write("INFO", message, details);
  },

  warn(message, details = null) {
    write("WARN", message, details);
  },

  success(message, details = null) {
    write("SUCCESS", message, details);
  },

  error(message, error = null, context = null) {
    write("ERROR", message);

    if (error) {
      console.log(chalk.red(`  └─ ${error.message || error}`));

      if (error.stack) {
        console.log(chalk.dim(error.stack));
      }
    }

    if (context) {
      console.log(
        chalk.dim(`  └─ Context: ${JSON.stringify(context, null, 2)}`),
      );
    }
  },

  command(userId, commandName, guildId = null) {
    const location = guildId ? `guild:${guildId}` : "DM";

    console.log(
      `${getTimestamp()} ${
        isDev ? gradients.COMMAND("[COMMAND]") : "[COMMAND]"
      } ${chalk.white(
        `User ${chalk.cyan(userId)} → /${chalk.green(
          commandName,
        )} (${chalk.yellow(location)})`,
      )}`,
    );
  },

  api(method, endpoint, status, duration = null) {
    const statusColor =
      status >= 200 && status < 300
        ? chalk.green
        : status >= 400 && status < 500
          ? chalk.yellow
          : chalk.red;

    const durationText = duration ? chalk.gray(` ${duration}ms`) : "";

    console.log(
      `${getTimestamp()} ${
        isDev ? gradients.API("[API]") : "[API]"
      } ${chalk.blue(method)} ${chalk.white(endpoint)} → ${statusColor(status)}${durationText}`,
    );
  },
};

/* ================================
   🔁 Backward Compatibility
================================ */
// (So your old code still works)

export const log = (type, message, details = null) =>
  logger.log(type, message, details);

export const logApi = (...args) => logger.api(...args);

export const logError = (type, error, context = null) =>
  logger.error(type, error, context);

export const logCommand = (...args) => logger.command(...args);
