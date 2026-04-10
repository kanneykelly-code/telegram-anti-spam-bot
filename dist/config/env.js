"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.env = void 0;
require("dotenv/config");
const zod_1 = require("zod");
const envSchema = zod_1.z.object({
    BOT_TOKEN: zod_1.z.string().min(1, "BOT_TOKEN is required"),
    BOT_MODE: zod_1.z.enum(["polling", "webhook"]).default("polling"),
    WEBHOOK_URL: zod_1.z.string().url().optional(),
    WEBHOOK_PATH: zod_1.z.string().default("/telegram/webhook"),
    WEBHOOK_SECRET: zod_1.z.string().optional(),
    LOG_LEVEL: zod_1.z
        .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
        .default("info"),
    DATABASE_PATH: zod_1.z.string().min(1).default("./data/bot.db"),
    // AI
    OLLAMA_URL: zod_1.z.string().url().default("http://localhost:11434"),
    OLLAMA_MODEL: zod_1.z.string().optional(),
    OPENROUTER_API_KEY: zod_1.z.string().optional(),
    OPENROUTER_MODEL: zod_1.z.string().optional(),
});
const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
    const issues = parsed.error.issues
        .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
        .join("; ");
    throw new Error(`Invalid environment configuration: ${issues}`);
}
if (parsed.data.BOT_MODE === "webhook" && !parsed.data.WEBHOOK_URL) {
    throw new Error("WEBHOOK_URL is required when BOT_MODE=webhook");
}
exports.env = parsed.data;
