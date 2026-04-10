import { fetch } from "undici";
import { env } from "../../config/env";
import { moderationVerdictSchema, type ModerationVerdict } from "../types";

type OpenRouterResponse = {
  choices?: Array<{
    message?: { content?: string };
  }>;
};

const buildPrompt = (text: string): string => {
  return [
    "You are a spam detection engine for Telegram group chats.",
    "Return STRICT JSON ONLY. No markdown. No prose.",
    'Schema: {"risk_label": string, "confidence": number (0..1), "action_hint": "none"|"delete"|"mute"|"ban", "reasons": string[]}.',
    "confidence is probability of spam/scam.",
    "",
    `MESSAGE:\n${text}`,
  ].join("\n");
};

export const analyzeTextWithOpenRouter = async (text: string): Promise<ModerationVerdict> => {
  if (!env.OPENROUTER_API_KEY) {
    throw new Error("OPENROUTER_API_KEY is required to use OpenRouter analysis");
  }
  if (!env.OPENROUTER_MODEL) {
    throw new Error("OPENROUTER_MODEL is required to use OpenRouter analysis");
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);

  try {
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${env.OPENROUTER_API_KEY}`,
      },
      body: JSON.stringify({
        model: env.OPENROUTER_MODEL,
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

    const data = (await res.json()) as OpenRouterResponse;
    const content = data.choices?.[0]?.message?.content;
    if (!content || typeof content !== "string") {
      throw new Error("OpenRouter returned empty content");
    }

    let json: unknown;
    try {
      json = JSON.parse(content);
    } catch (e) {
      throw new Error(
        `OpenRouter response is not valid JSON: ${e instanceof Error ? e.message : "unknown"}`,
      );
    }

    return moderationVerdictSchema.parse(json);
  } finally {
    clearTimeout(timeout);
  }
};
