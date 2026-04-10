"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const bot_1 = require("./bot");
const index_1 = require("./db/index");
const runtime = (0, bot_1.createBot)();
(0, index_1.getDb)();
const shutdown = async (signal) => {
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
void (0, bot_1.launchBot)(runtime);
