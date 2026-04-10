import { getDb } from "./index";

export type ActionSeverity = "none" | "delete" | "mute" | "ban";

export type ReputationSnapshot = {
  userId: number;
  score: number;
  trustLevel: "trusted" | "neutral" | "watch" | "high_risk";
  lastDecayAt: number;
  createdAt: number;
  updatedAt: number;
};

export type ModerationEventInput = {
  userId: number;
  chatId: number;
  messageId?: number;
  riskLabel: string;
  confidence: number;
  actionTaken: ActionSeverity;
  reasons: string[];
};

const PENALTY_BY_ACTION: Record<ActionSeverity, number> = {
  none: 0,
  delete: -10,
  mute: -25,
  ban: -60,
};

const DECAY_INTERVAL_SECONDS = 24 * 60 * 60;
const DECAY_POINTS_PER_INTERVAL = 2;

const resolveTrustLevel = (
  score: number,
): ReputationSnapshot["trustLevel"] => {
  if (score <= -120) {
    return "high_risk";
  }
  if (score <= -40) {
    return "watch";
  }
  if (score >= 25) {
    return "trusted";
  }
  return "neutral";
};

const upsertUserIfMissing = (userId: number): void => {
  const db = getDb();
  const now = Math.floor(Date.now() / 1000);

  db.prepare(
    `
      INSERT INTO user_reputation (user_id, score, trust_level, last_decay_at, created_at, updated_at)
      VALUES (@userId, 0, 'neutral', @now, @now, @now)
      ON CONFLICT(user_id) DO NOTHING
    `,
  ).run({ userId, now });
};

export const getUserReputation = (userId: number): ReputationSnapshot => {
  const db = getDb();
  upsertUserIfMissing(userId);

  const row = db
    .prepare(
      `
        SELECT user_id, score, trust_level, last_decay_at, created_at, updated_at
        FROM user_reputation
        WHERE user_id = ?
      `,
    )
    .get(userId) as
    | {
        user_id: number;
        score: number;
        trust_level: ReputationSnapshot["trustLevel"];
        last_decay_at: number;
        created_at: number;
        updated_at: number;
      }
    | undefined;

  if (!row) {
    throw new Error(`Failed to load reputation for user ${userId}`);
  }

  return {
    userId: row.user_id,
    score: row.score,
    trustLevel: row.trust_level,
    lastDecayAt: row.last_decay_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
};

export const applyForgivenessDecay = (userId: number): ReputationSnapshot => {
  const db = getDb();
  const now = Math.floor(Date.now() / 1000);
  const current = getUserReputation(userId);
  const elapsedSeconds = now - current.lastDecayAt;
  const intervals = Math.floor(elapsedSeconds / DECAY_INTERVAL_SECONDS);

  if (intervals <= 0) {
    return current;
  }

  const moveBy = intervals * DECAY_POINTS_PER_INTERVAL;
  const decayedScore =
    current.score < 0
      ? Math.min(0, current.score + moveBy)
      : Math.max(0, current.score - moveBy);

  const trustLevel = resolveTrustLevel(decayedScore);
  const newLastDecayAt = current.lastDecayAt + intervals * DECAY_INTERVAL_SECONDS;

  db.prepare(
    `
      UPDATE user_reputation
      SET score = @score,
          trust_level = @trustLevel,
          last_decay_at = @lastDecayAt,
          updated_at = @updatedAt
      WHERE user_id = @userId
    `,
  ).run({
    userId,
    score: decayedScore,
    trustLevel,
    lastDecayAt: newLastDecayAt,
    updatedAt: now,
  });

  return getUserReputation(userId);
};

export const applyActionPenalty = (
  userId: number,
  action: ActionSeverity,
): ReputationSnapshot => {
  const db = getDb();
  const now = Math.floor(Date.now() / 1000);

  const decayed = applyForgivenessDecay(userId);
  const penalty = PENALTY_BY_ACTION[action] ?? 0;
  const score = decayed.score + penalty;
  const trustLevel = resolveTrustLevel(score);

  db.prepare(
    `
      UPDATE user_reputation
      SET score = @score,
          trust_level = @trustLevel,
          updated_at = @updatedAt
      WHERE user_id = @userId
    `,
  ).run({
    userId,
    score,
    trustLevel,
    updatedAt: now,
  });

  return getUserReputation(userId);
};

export const recordModerationEvent = (event: ModerationEventInput): number => {
  const db = getDb();
  const now = Math.floor(Date.now() / 1000);

  const result = db
    .prepare(
      `
        INSERT INTO moderation_events (
          user_id, chat_id, message_id, risk_label, confidence, action_taken, reasons_json, created_at
        ) VALUES (
          @userId, @chatId, @messageId, @riskLabel, @confidence, @actionTaken, @reasonsJson, @createdAt
        )
      `,
    )
    .run({
      userId: event.userId,
      chatId: event.chatId,
      messageId: event.messageId ?? null,
      riskLabel: event.riskLabel,
      confidence: event.confidence,
      actionTaken: event.actionTaken,
      reasonsJson: JSON.stringify(event.reasons),
      createdAt: now,
    });

  return Number(result.lastInsertRowid);
};
