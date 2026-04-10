import pino, { type Logger } from "pino";
import { Telegraf, type Context } from "telegraf";
import { env } from "./config/env";
import {
  dispatchModerationAction,
  type ModerationAction,
} from "./moderation/actions/telegram";
import { runModerationPipeline } from "./moderation/pipeline";
import {
  applyActionPenalty,
  recordModerationEvent,
  getUserReputation,
} from "./db/reputation";

const createLogger = (): Logger => pino({ level: env.LOG_LEVEL });

const isUserAdmin = async (ctx: Context): Promise<boolean> => {
  if (!ctx.from || !ctx.chat) return false;
  if (ctx.chat.type === "private") return true;
  try {
    const member = await ctx.telegram.getChatMember(ctx.chat.id, ctx.from.id);
    return ["administrator", "creator"].includes(member.status);
  } catch {
    return false;
  }
};

export type BotRuntime = { bot: Telegraf<Context>; logger: Logger };

export const createBot = (): BotRuntime => {
  const logger = createLogger();
  const bot = new Telegraf(env.BOT_TOKEN);

  bot.catch((error) => logger.error({ error }, "Unhandled bot error"));

  // Лог входящих обновлений
  bot.use(async (ctx, next) => {
    logger.info(
      { updateType: ctx.updateType, chatId: ctx.chat?.id },
      "Incoming update",
    );
    return next();
  });

  // КОМАНДА: /status
  bot.command("status", async (ctx) => {
    console.log("!!! [COMMAND] /status triggered");
    if (!(await isUserAdmin(ctx))) return;
    await ctx.reply(
      `✅ Bot is online\nMode: ${env.BOT_MODE}\nLog Level: ${env.LOG_LEVEL}`,
    );
  });

  // КОМАНДА: /rep
  bot.command("rep", async (ctx) => {
    console.log("!!! [COMMAND] /rep triggered");
    if (!ctx.from || !ctx.message || !("text" in ctx.message)) return;

    const msg = ctx.message as any;
    const targetUserId = msg.reply_to_message?.from?.id || ctx.from.id;
    const targetName = msg.reply_to_message?.from?.first_name || "You";

    const rep = getUserReputation(targetUserId);
    await ctx.reply(
      `📊 Reputation for ${targetName}:\nScore: ${rep.score}\nLevel: ${rep.trustLevel}`,
    );
  });

  // ОСНОВНАЯ МОДЕРАЦИЯ
  bot.on(["message", "edited_message"], async (ctx, next) => {
    const msg = (ctx.message || ctx.editedMessage) as any;
    if (!msg || !ctx.chat) return next();

    // Пропускаем команды, чтобы они обрабатывались выше
    if (msg.text?.startsWith("/")) return next();

    // Игнорируем админов в группах
    if (ctx.chat.type !== "private" && (await isUserAdmin(ctx))) return next();

    const messageText = msg.text || msg.caption || "";
    const hasMedia = !!(
      msg.photo ||
      msg.sticker ||
      msg.animation ||
      msg.document ||
      msg.video
    );

    const verdict = await runModerationPipeline({
      chatId: ctx.chat.id,
      userId: ctx.from?.id ?? 0,
      messageId: msg.message_id,
      text: messageText,
      hasMedia,
    });

    if (verdict.action_hint === "none") return next();

    const result = await dispatchModerationAction(ctx, logger, {
      action: verdict.action_hint,
      reason: verdict.reasons.join("; "),
    });

    if (ctx.from?.id) {
      recordModerationEvent({
        userId: ctx.from.id,
        chatId: ctx.chat.id,
        messageId: msg.message_id,
        riskLabel: verdict.risk_label,
        confidence: verdict.confidence,
        actionTaken: verdict.action_hint,
        reasons: verdict.reasons,
      });
      if (result.ok && !result.skipped) {
        applyActionPenalty(ctx.from.id, verdict.action_hint);
      }
    }

    return next();
  });

  return { bot, logger };
};

export const launchBot = async (runtime: BotRuntime): Promise<void> => {
  await runtime.bot.launch();
  runtime.logger.info("Bot launched");
};
