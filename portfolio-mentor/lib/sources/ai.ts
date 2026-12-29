import type { ChatMessage } from "../contracts.ts";
import { SourceError } from "./http.ts";

// Google Gemini free tier. If one model is busy or retired, the next is tried.
// Free model list: https://ai.google.dev/gemini-api/docs/pricing
const DEFAULT_MODELS = ["gemini-3.8-flash", "gemini-3.5-flash-lite"];

export function hasAI(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

function models(): string[] {
  const chosen = process.env.GEMINI_MODEL?.trim();
  return chosen ? [chosen, ...DEFAULT_MODELS.filter((m) => m !== chosen)] : DEFAULT_MODELS;
}

interface GeminiResponse {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
}

export interface AskOptions {
  system: string;
  messages: ChatMessage[];
  /** Ask for a JSON answer. Parse it with parseAIJson. */
  json?: boolean;
  timeoutMs?: number;
}

/** Answers are not cached here. Wrap calls that repeat in cached() from lib/cache.ts. */
export async function askAI(o: AskOptions): Promise<string> {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) throw new SourceError("Google Gemini");
  const body = JSON.stringify({
    systemInstruction: { parts: [{ text: o.system }] },
    contents: o.messages.map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.text }],
    })),
    ...(o.json ? { generationConfig: { responseMimeType: "application/json" } } : {}),
  });
  let failure = new SourceError("Google Gemini");
  for (const model of models()) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": key },
          body,
          cache: "no-store",
          signal: AbortSignal.timeout(o.timeoutMs ?? 25_000),
        },
      );
      if (!res.ok) {
        failure = new SourceError("Google Gemini", res.status);
        continue;
      }
      const data = (await res.json()) as GeminiResponse;
      const text = (data.candidates?.[0]?.content?.parts ?? [])
        .filter((p) => !p.thought)
        .map((p) => p.text ?? "")
        .join("")
        .trim();
      if (text) return text;
    } catch {
      failure = new SourceError("Google Gemini");
    }
  }
  throw failure;
}

/** Parses a JSON answer, with or without a code fence. Returns null if it is not JSON. */
export function parseAIJson(text: string): unknown {
  try {
    return JSON.parse(text.replace(/^\s*```(?:json)?\s*/i, "").replace(/\s*```\s*$/, ""));
  } catch {
    return null;
  }
}
