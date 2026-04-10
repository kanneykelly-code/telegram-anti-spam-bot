import { createBot, launchBot } from "./bot";
import { getDb } from "./db/index";

const runtime = createBot();
getDb();

const shutdown = async (signal: NodeJS.Signals): Promise<void> => {
  runtime.logger.info({ signal }, "Shutting down bot");
  runtime.bot.stop(signal);
};

process.once("SIGINT", () => void shutdown("SIGINT"));
process.once("SIGTERM", () => void shutdown("SIGTERM"));

process.on("unhandledRejection", (reason) => {
  runtime.logger.error({ reason }, "Unhandled promise rejection");
});

process.on("uncaughtException", (error) => {
  runtime.logger.fatal({ error }, "Uncaught exception");
  process.exit(1);
});

void launchBot(runtime);
