"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.analyzeTextWithOllama = void 0;
const undici_1 = require("undici");
const env_1 = require("../../config/env");
const types_1 = require("../types");
const buildPrompt = (text) => {
    return [
        "You are a spam detection engine for Telegram group chats.",
        "Analyze the message and respond with STRICT JSON ONLY (no markdown, no extra text).",
        'Schema: {"risk_label": string, "confidence": number (0..1), "action_hint": "none"|"delete"|"mute"|"ban", "reasons": string[]}.',
        "confidence is probability of spam/scam.",
        "action_hint should be conservative.",
        "",
        `MESSAGE:\n${text}`,
    ].join("\n");
};
const analyzeTextWithOllama = async (text) => {
    if (!env_1.env.OLLAMA_MODEL) {
        throw new Error("OLLAMA_MODEL is required to use Ollama analysis");
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);
    try {
        const res = await (0, undici_1.fetch)(`${env_1.env.OLLAMA_URL}/api/chat`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                model: env_1.env.OLLAMA_MODEL,
                stream: false,
                format: "json",
                messages: [
                    { role: "system", content: "Return JSON only." },
                    { role: "user", content: buildPrompt(text) },
                ],
            }),
            signal: controller.signal,
        });
        if (!res.ok) {
            const body = await res.text().catch(() => "");
            throw new Error(`Ollama HTTP ${res.status}: ${body}`);
        }
        const data = (await res.json());
        const content = data.message?.content;
        if (!content || typeof content !== "string") {
            throw new Error("Ollama returned empty content");
        }
        let json;
        try {
            json = JSON.parse(content);
        }
        catch (e) {
            throw new Error(`Ollama response is not valid JSON: ${e instanceof Error ? e.message : "unknown"}`);
        }
        return types_1.moderationVerdictSchema.parse(json);
    }
    finally {
        clearTimeout(timeout);
    }
};
exports.analyzeTextWithOllama = analyzeTextWithOllama;
