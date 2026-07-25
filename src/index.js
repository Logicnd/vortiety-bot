import { startApi } from "./api/server.js";
import { login } from "./bot/client.js";
import { logger } from "./utils/logger.js";
import { validateStoredSessions, ensureRefreshTokens } from "./utils/sessionStorage.js";
import { validateVortexSession } from "./api/utils/vortexRequest.js";

async function bootstrap() {
  try {
    logger.log("SYSTEM", "Starting Vortex services...");

    await startApi();
    logger.log("API", "API server started");

    const migratedTokens = ensureRefreshTokens();
    if (migratedTokens > 0) {
      logger.log("API", `Issued refresh tokens for ${migratedTokens} linked account(s)`);
    }

    const sessionHealth = await validateStoredSessions(validateVortexSession);
    if (sessionHealth.checked > 0) {
      logger.log(
        "API",
        `Session check: ${sessionHealth.valid} valid, ${sessionHealth.expired} expired (${sessionHealth.linked} linked accounts)`,
      );
    }

    await login();
    logger.log("BOT", "Discord bot logged in");

    logger.success("✅ Vortex Bot + API started successfully");
  } catch (error) {
    logger.error("Failed to start application", error);
    process.exit(1);
  }
}

process.on("unhandledRejection", (reason) => {
  logger.error("Unhandled promise rejection", reason);
});

process.on("uncaughtException", (error) => {
  logger.error("Uncaught exception", error);
  process.exit(1);
});

bootstrap();
