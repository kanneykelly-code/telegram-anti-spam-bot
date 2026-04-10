"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.launchBot = exports.createBot = void 0;
const pino_1 = __importDefault(require("pino"));
const telegraf_1 = require("telegraf");
const env_1 = require("./config/env");
const telegram_1 = require("./moderation/actions/telegram");
const pipeline_1 = require("./moderation/pipeline");
const reputation_1 = require("./db/reputation");
const GROUP_CHAT_TYPES = new Set(["group", "supergroup"]);
const createLogger = () => {
    return (0, pino_1.default)({
        level: env_1.env.LOG_LEVEL,
    });
};
const isGroupContext = (ctx) => {
    const chatType = ctx.chat?.type;
    return Boolean(chatType && GROUP_CHAT_TYPES.has(chatType));
};
const isUserAdmin = async (ctx) => {
    const userId = ctx.from?.id;
    const chatId = ctx.chat?.id;
    if (!userId || !chatId)
        return false;
    try {
        const member = await ctx.telegram.getChatMember(chatId, userId);
        return member.status === "administrator" || member.status === "creator";
    }
    catch {
        return false;
    }
};
const createBot = () => {
    const logger = createLogger();
    const bot = new telegraf_1.Telegraf(env_1.env.BOT_TOKEN);
    // Глобальный обработчик ошибок
    bot.catch((error, ctx) => {
        logger.error({ error, updateType: ctx.updateType, chatId: ctx.chat?.id }, "Unhandled bot error");
    });
    // Логирование входящих сообщений
    bot.use(async (ctx, next) => {
        logger.info({
            updateType: ctx.updateType,
            chatId: ctx.chat?.id,
            fromId: ctx.from?.id,
        }, "Incoming update");
        await next();
    });
    /**
     * ШАГ 7: Команды админа
     */
    // Команда /status - проверка работы
    bot.command("status", async (ctx) => {
        if (!(await isUserAdmin(ctx)))
            return;
        const mode = env_1.env.BOT_MODE;
        await ctx.reply(`✅ Bot is online\nMode: ${mode}\nLog Level: ${env_1.env.LOG_LEVEL}`);
    });
    // Команда /rep - проверить репутацию
    bot.command("rep", async (ctx) => {
        if (!ctx.from)
            return;
        // Если ответили на чье-то сообщение - проверяем того юзера, если нет - себя
        const targetUserId = ctx.message.reply_to_message?.from?.id || ctx.from.id;
        const targetName = ctx.message.reply_to_message?.from?.first_name || "You";
        const rep = (0, reputation_1.getUserReputation)(targetUserId);
        await ctx.reply(`📊 Reputation for ${targetName}:\nScore: ${rep.score}\nLevel: ${rep.trustLevel}`);
    });
    // Основная логика модерации
    bot.on("message", async (ctx, next) => {
        // Пропускаем личку и админов
        if (!isGroupContext(ctx) || (await isUserAdmin(ctx))) {
            return next();
        }
        const messageText = ("text" in ctx.message && typeof ctx.message.text === "string"
            ? ctx.message.text
            : "") ||
            ("caption" in ctx.message && typeof ctx.message.caption === "string"
                ? ctx.message.caption
                : "");
        const hasMedia = "photo" in ctx.message ||
            "sticker" in ctx.message ||
            "animation" in ctx.message ||
            "document" in ctx.message ||
            "video" in ctx.message;
        // Запуск конвейера модерации
        const verdict = await (0, pipeline_1.runModerationPipeline)({
            chatId: ctx.chat.id,
            userId: ctx.from?.id ?? 0,
            messageId: ctx.message.message_id,
            text: messageText,
            hasMedia,
        });
        const actionToTake = verdict.action_hint;
        // Выполнение действия (удаление/мут/бан)
        const result = await (0, telegram_1.dispatchModerationAction)(ctx, logger, {
            action: actionToTake,
            reason: verdict.reasons.join("; "),
        });
        // Запись в базу и штраф
        if (ctx.from?.id) {
            (0, reputation_1.recordModerationEvent)({
                userId: ctx.from.id,
                chatId: ctx.chat.id,
                messageId: ctx.message.message_id,
                riskLabel: verdict.risk_label,
                confidence: verdict.confidence,
                actionTaken: actionToTake,
                reasons: verdict.reasons,
            });
            if (result.ok && !result.skipped && actionToTake !== "none") {
                (0, reputation_1.applyActionPenalty)(ctx.from.id, actionToTake);
            }
        }
        await next();
    });
    return { bot, logger };
};
exports.createBot = createBot;
const launchBot = async (runtime) => {
    const { bot, logger } = runtime;
    if (env_1.env.BOT_MODE === "webhook") {
        await bot.launch({
            webhook: {
                domain: env_1.env.WEBHOOK_URL,
                hookPath: env_1.env.WEBHOOK_PATH,
                secretToken: env_1.env.WEBHOOK_SECRET,
            },
        });
        logger.info("Bot launched in WEBHOOK mode");
    }
    else {
        await bot.launch();
        logger.info("Bot launched in POLLING mode");
    }
};
exports.launchBot = launchBot;
