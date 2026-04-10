import type { ChatPermissions } from "@telegraf/types/manage";
import type { Context } from "telegraf";
import type { Logger } from "pino";
import { moderationConfig } from "../../config/moderation";

export type ModerationAction = "delete" | "mute" | "ban" | "none";

export type ModerationActionRequest = {
  action: ModerationAction;
  reason: string;
};

export type ModerationActionResult =
  | { ok: true; action: ModerationAction; skipped: boolean }
  | { ok: false; action: ModerationAction; error: string };

const isAdminOrOwner = (status: string): boolean => {
  return status === "administrator" || status === "creator";
};

const isMessageTooOldError = (error: unknown): boolean => {
  if (!(error instanceof Error)) {
    return false;
  }

  const message = error.message.toLowerCase();
  return (
    message.includes("message can't be deleted") ||
    message.includes("message to delete not found") ||
    message.includes("message is not modified")
  );
};

type BotPermissionSnapshot = {
  canDeleteMessages: boolean;
  canRestrictMembers: boolean;
};

const getBotPermissions = async (ctx: Context): Promise<BotPermissionSnapshot> => {
  if (!ctx.chat?.id) {
    return { canDeleteMessages: false, canRestrictMembers: false };
  }

  const botMember = await ctx.telegram.getChatMember(ctx.chat.id, ctx.botInfo.id);
  const canDeleteMessages =
    botMember.status === "creator" ||
    (botMember.status === "administrator" && botMember.can_delete_messages === true);
  const canRestrictMembers =
    botMember.status === "creator" ||
    (botMember.status === "administrator" && botMember.can_restrict_members === true);

  return { canDeleteMessages, canRestrictMembers };
};

const canModerateUser = async (ctx: Context): Promise<boolean> => {
  if (!ctx.chat?.id || !ctx.from?.id) {
    return false;
  }

  const targetMember = await ctx.telegram.getChatMember(ctx.chat.id, ctx.from.id);
  return !isAdminOrOwner(targetMember.status);
};

export const dispatchModerationAction = async (
  ctx: Context,
  logger: Logger,
  request: ModerationActionRequest,
): Promise<ModerationActionResult> => {
  const action = request.action;

  if (action === "none") {
    return { ok: true, action, skipped: true };
  }

  if (!ctx.chat?.id || !ctx.from?.id || !("message" in ctx.update)) {
    return { ok: true, action, skipped: true };
  }

  const permissions = await getBotPermissions(ctx);
  const targetIsModeratable = await canModerateUser(ctx);
  if (!targetIsModeratable) {
    logger.info({ action, userId: ctx.from.id, reason: request.reason }, "Skipping action for admin");
    return { ok: true, action, skipped: true };
  }

  try {
    const messageId = ctx.message?.message_id;
    switch (action) {
      case "delete": {
        if (!permissions.canDeleteMessages || !messageId) {
          logger.warn({ action, chatId: ctx.chat.id }, "Missing delete permission or message id");
          return { ok: true, action, skipped: true };
        }
        await ctx.telegram.deleteMessage(ctx.chat.id, messageId);
        return { ok: true, action, skipped: false };
      }
      case "mute": {
        if (!permissions.canRestrictMembers) {
          logger.warn({ action, chatId: ctx.chat.id }, "Missing restrict permission");
          return { ok: true, action, skipped: true };
        }
        const mutedPermissions: ChatPermissions = {
          can_send_messages: false,
        };
        await ctx.telegram.restrictChatMember(ctx.chat.id, ctx.from.id, {
          permissions: mutedPermissions,
          until_date: Math.floor(Date.now() / 1000) + moderationConfig.muteDurationSeconds,
        });
        return { ok: true, action, skipped: false };
      }
      case "ban": {
        if (!permissions.canRestrictMembers) {
          logger.warn({ action, chatId: ctx.chat.id }, "Missing restrict permission");
          return { ok: true, action, skipped: true };
        }
        await ctx.telegram.banChatMember(ctx.chat.id, ctx.from.id);
        return { ok: true, action, skipped: false };
      }
      default:
        return { ok: true, action: "none", skipped: true };
    }
  } catch (error) {
    if (action === "delete" && isMessageTooOldError(error)) {
      logger.info({ action, error }, "Delete skipped because message is too old");
      return { ok: true, action, skipped: true };
    }

    logger.error({ action, error }, "Moderation action failed");
    return {
      ok: false,
      action,
      error: error instanceof Error ? error.message : "Unknown action error",
    };
  }
};
