"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.analyzeTextWithOpenRouter = void 0;
const undici_1 = require("undici");
const env_1 = require("../../config/env");
const types_1 = require("../types");
const buildPrompt = (text) => {
    return [
        "You are a spam detection engine for Telegram group chats.",
        "Return STRICT JSON ONLY. No markdown. No prose.",
        'Schema: {"risk_label": string, "confidence": number (0..1), "action_hint": "none"|"delete"|"mute"|"ban", "reasons": string[]}.',
        "confidence is probability of spam/scam.",
        "",
        `MESSAGE:\n${text}`,
    ].join("\n");
};
const analyzeTextWithOpenRouter = async (text) => {
    if (!env_1.env.OPENROUTER_API_KEY) {
        throw new Error("OPENROUTER_API_KEY is required to use OpenRouter analysis");
    }
    if (!env_1.env.OPENROUTER_MODEL) {
        throw new Error("OPENROUTER_MODEL is required to use OpenRouter analysis");
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15_000);
    try {
        const res = await (0, undici_1.fetch)("https://openrouter.ai/api/v1/chat/completions", {
            method: "POST",
            headers: {
                "content-type": "application/json",
                authorization: `Bearer ${env_1.env.OPENROUTER_API_KEY}`,
            },
            body: JSON.stringify({
                model: env_1.env.OPENROUTER_MODEL,
                temperature: 0,
                messages: [
                    { role: "system", content: "Return JSON only." },
                    { role: "user", content: buildPrompt(text) },
                ],
            }),
            signal: controller.signal,
        });
        if (!res.ok) {
            const body = await res.text().catch(() => "");
            throw new Error(`OpenRouter HTTP ${res.status}: ${body}`);
        }
        const data = (await res.json());
        const content = data.choices?.[0]?.message?.content;
        if (!content || typeof content !== "string") {
            throw new Error("OpenRouter returned empty content");
        }
        let json;
        try {
            json = JSON.parse(content);
        }
        catch (e) {
            throw new Error(`OpenRouter response is not valid JSON: ${e instanceof Error ? e.message : "unknown"}`);
        }
        return types_1.moderationVerdictSchema.parse(json);
    }
    finally {
        clearTimeout(timeout);
    }
};
exports.analyzeTextWithOpenRouter = analyzeTextWithOpenRouter;
