import express from "express";
import path from "path";
import { fileURLToPath } from "url";

import config from "../config.js";
import { logger } from "../utils/logger.js";

import gamesRouter from "./routes/games.js";
import externalRouter from "./routes/external.js";
import imagesRouter from "./routes/images.js";
import monitoringRouter from "./routes/monitoring.js";
import discordRouter from "./routes/discord.js";
import economyRouter from "./routes/economy.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

app.use(express.json());
app.use(express.static(path.join(__dirname, "../public")));

app.use("/api/games", gamesRouter);
app.use("/api/external", externalRouter);
app.use("/api/images", imagesRouter);
app.use("/api/monitoring", monitoringRouter);
app.use("/api/discord", discordRouter);
app.use("/api/economy", economyRouter);

export function startApi() {
  return new Promise((resolve, reject) => {
    const server = app.listen(config.port, () => {
      logger.log("API", `Running → http://localhost:${config.port}`);
      resolve(server);
    });

    server.on("error", reject);
  });
}

export default app;
