"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.recordModerationEvent = exports.applyActionPenalty = exports.applyForgivenessDecay = exports.getUserReputation = void 0;
const index_1 = require("./index");
const PENALTY_BY_ACTION = {
    none: 0,
    delete: -10,
    mute: -25,
    ban: -60,
};
const DECAY_INTERVAL_SECONDS = 24 * 60 * 60;
const DECAY_POINTS_PER_INTERVAL = 2;
const resolveTrustLevel = (score) => {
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
const upsertUserIfMissing = (userId) => {
    const db = (0, index_1.getDb)();
    const now = Math.floor(Date.now() / 1000);
    db.prepare(`
      INSERT INTO user_reputation (user_id, score, trust_level, last_decay_at, created_at, updated_at)
      VALUES (@userId, 0, 'neutral', @now, @now, @now)
      ON CONFLICT(user_id) DO NOTHING
    `).run({ userId, now });
};
const getUserReputation = (userId) => {
    const db = (0, index_1.getDb)();
    upsertUserIfMissing(userId);
    const row = db
        .prepare(`
        SELECT user_id, score, trust_level, last_decay_at, created_at, updated_at
        FROM user_reputation
        WHERE user_id = ?
      `)
        .get(userId);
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
exports.getUserReputation = getUserReputation;
const applyForgivenessDecay = (userId) => {
    const db = (0, index_1.getDb)();
    const now = Math.floor(Date.now() / 1000);
    const current = (0, exports.getUserReputation)(userId);
    const elapsedSeconds = now - current.lastDecayAt;
    const intervals = Math.floor(elapsedSeconds / DECAY_INTERVAL_SECONDS);
    if (intervals <= 0) {
        return current;
    }
    const moveBy = intervals * DECAY_POINTS_PER_INTERVAL;
    const decayedScore = current.score < 0
        ? Math.min(0, current.score + moveBy)
        : Math.max(0, current.score - moveBy);
    const trustLevel = resolveTrustLevel(decayedScore);
    const newLastDecayAt = current.lastDecayAt + intervals * DECAY_INTERVAL_SECONDS;
    db.prepare(`
      UPDATE user_reputation
      SET score = @score,
          trust_level = @trustLevel,
          last_decay_at = @lastDecayAt,
          updated_at = @updatedAt
      WHERE user_id = @userId
    `).run({
        userId,
        score: decayedScore,
        trustLevel,
        lastDecayAt: newLastDecayAt,
        updatedAt: now,
    });
    return (0, exports.getUserReputation)(userId);
};
exports.applyForgivenessDecay = applyForgivenessDecay;
const applyActionPenalty = (userId, action) => {
    const db = (0, index_1.getDb)();
    const now = Math.floor(Date.now() / 1000);
    const decayed = (0, exports.applyForgivenessDecay)(userId);
    const penalty = PENALTY_BY_ACTION[action] ?? 0;
    const score = decayed.score + penalty;
    const trustLevel = resolveTrustLevel(score);
    db.prepare(`
      UPDATE user_reputation
      SET score = @score,
          trust_level = @trustLevel,
          updated_at = @updatedAt
      WHERE user_id = @userId
    `).run({
        userId,
        score,
        trustLevel,
        updatedAt: now,
    });
    return (0, exports.getUserReputation)(userId);
};
exports.applyActionPenalty = applyActionPenalty;
const recordModerationEvent = (event) => {
    const db = (0, index_1.getDb)();
    const now = Math.floor(Date.now() / 1000);
    const result = db
        .prepare(`
        INSERT INTO moderation_events (
          user_id, chat_id, message_id, risk_label, confidence, action_taken, reasons_json, created_at
        ) VALUES (
          @userId, @chatId, @messageId, @riskLabel, @confidence, @actionTaken, @reasonsJson, @createdAt
        )
      `)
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
exports.recordModerationEvent = recordModerationEvent;
