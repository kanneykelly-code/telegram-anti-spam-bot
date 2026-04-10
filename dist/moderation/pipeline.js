"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runModerationPipeline = void 0;
const ollama_1 = require("./ai/ollama");
const openrouter_1 = require("./ai/openrouter");
const reputation_1 = require("../db/reputation");
const normalizeText = (text) => {
    return text
        .replace(/\u200B/g, "")
        .replace(/\s+/g, " ")
        .trim();
};
const countLinks = (text) => {
    const matches = text.match(/https?:\/\/\S+|t\.me\/\S+|www\.\S+/gi);
    return matches?.length ?? 0;
};
const hasRepeatedPattern = (text) => {
    if (text.length < 20)
        return false;
    const tokens = text.toLowerCase().split(/\s+/).filter(Boolean);
    const counts = new Map();
    for (const t of tokens) {
        counts.set(t, (counts.get(t) ?? 0) + 1);
        if ((counts.get(t) ?? 0) >= 4)
            return true;
    }
    return /(.)\1{8,}/.test(text);
};
const capsRatio = (text) => {
    const letters = text.match(/[a-z]/gi);
    if (!letters || letters.length === 0)
        return 0;
    const upper = text.match(/[A-Z]/g);
    return (upper?.length ?? 0) / letters.length;
};
const runHeuristics = (text) => {
    const links = countLinks(text);
    if (links >= 3) {
        return {
            risk_label: "spam_link_flood",
            confidence: 0.9,
            action_hint: "mute",
            reasons: [`multiple links detected (${links})`],
        };
    }
    if (links >= 1 && /free|airdrop|profit|giveaway|crypto|wallet/i.test(text)) {
        return {
            risk_label: "scam_crypto",
            confidence: 0.85,
            action_hint: "delete",
            reasons: ["link + scam keyword match"],
        };
    }
    if (hasRepeatedPattern(text)) {
        return {
            risk_label: "spam_repetition",
            confidence: 0.75,
            action_hint: "delete",
            reasons: ["repeated tokens/characters"],
        };
    }
    const cr = capsRatio(text);
    if (text.length >= 40 && cr >= 0.75) {
        return {
            risk_label: "spam_all_caps",
            confidence: 0.7,
            action_hint: "delete",
            reasons: [`high caps ratio (${cr.toFixed(2)})`],
        };
    }
    return null;
};
/**
 * ШАГ 6: Логика принятия решения на основе уверенности и репутации
 */
const decideAction = (verdict, reputationScore) => {
    const conf = verdict.confidence;
    const rep = reputationScore;
    // 1. BAN: Уверенность > 95% ИЛИ (Уверенность > 80% при плохой репутации)
    if (conf >= 0.95 || (conf >= 0.8 && rep <= -40)) {
        return { ...verdict, action_hint: "ban" };
    }
    // 2. MUTE: Уверенность > 80% ИЛИ (Уверенность > 60% при отрицательной репутации)
    if (conf >= 0.8 || (conf >= 0.6 && rep < 0)) {
        return { ...verdict, action_hint: "mute" };
    }
    // 3. DELETE: Просто уверенность > 60%
    if (conf >= 0.6) {
        return { ...verdict, action_hint: "delete" };
    }
    // 4. НИЧЕГО: Если уверенность низкая
    return { ...verdict, action_hint: "none" };
};
const runModerationPipeline = async (input) => {
    const text = input.text ? normalizeText(input.text) : "";
    // Получаем репутацию пользователя из БД
    const userRep = (0, reputation_1.getUserReputation)(input.userId);
    let finalVerdict;
    if (text) {
        const heuristic = runHeuristics(text);
        if (heuristic) {
            finalVerdict = heuristic;
        }
        else {
            try {
                finalVerdict = await (0, ollama_1.analyzeTextWithOllama)(text);
            }
            catch (ollamaError) {
                try {
                    finalVerdict = await (0, openrouter_1.analyzeTextWithOpenRouter)(text);
                }
                catch {
                    finalVerdict = {
                        risk_label: "analysis_unavailable",
                        confidence: 0.1,
                        action_hint: "none",
                        reasons: ["AI analysis failed"],
                    };
                }
            }
        }
    }
    else if (input.hasMedia) {
        finalVerdict = {
            risk_label: "needs_vision",
            confidence: 0.2,
            action_hint: "none",
            reasons: ["media vision pending"],
        };
    }
    else {
        finalVerdict = {
            risk_label: "no_content",
            confidence: 0,
            action_hint: "none",
            reasons: ["empty"],
        };
    }
    // Применяем логику Шага 6
    return decideAction(finalVerdict, userRep.score);
};
exports.runModerationPipeline = runModerationPipeline;
