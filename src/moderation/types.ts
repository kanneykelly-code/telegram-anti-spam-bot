import { z } from "zod";

export const moderationVerdictSchema = z.object({
  risk_label: z.string().min(1),
  confidence: z.number().min(0).max(1),
  action_hint: z.enum(["none", "delete", "mute", "ban"]),
  reasons: z.array(z.string().min(1)).min(1),
});

export type ModerationVerdict = z.infer<typeof moderationVerdictSchema>;

export type ModerationInput = {
  chatId: number;
  userId: number;
  messageId: number;
  text?: string;
  hasMedia: boolean;
};

