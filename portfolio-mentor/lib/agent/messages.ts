import type { ChatMessage } from "../contracts.ts";

export const MAX_MESSAGES = 20;
export const MAX_CHARS = 2000;
export const MAX_BODY_BYTES = 32 * 1024;

/** Returns the messages from a request body, or null if anything about them is wrong. */
export function parseMessages(body: unknown): ChatMessage[] | null {
  const list = (body as { messages?: unknown } | null)?.messages;
  if (!Array.isArray(list) || list.length === 0 || list.length > MAX_MESSAGES) return null;
  const out: ChatMessage[] = [];
  for (const m of list as unknown[]) {
    if (typeof m !== "object" || m === null) return null;
    const { role, text } = m as Record<string, unknown>;
    if (role !== "user" && role !== "assistant") return null;
    if (typeof text !== "string" || !text.trim() || text.length > MAX_CHARS) return null;
    out.push({ role, text });
  }
  return out.at(-1)!.role === "user" ? out : null;
}

/** Drops the oldest messages until a long chat fits the limits above. */
export function fitHistory(messages: ChatMessage[]): ChatMessage[] {
  let list = messages.slice(-MAX_MESSAGES).map(({ role, text }) => ({ role, text: text.slice(0, MAX_CHARS) }));
  const size = () => new TextEncoder().encode(JSON.stringify({ messages: list })).length;
  while (list.length > 1 && (list[0]!.role === "assistant" || size() > MAX_BODY_BYTES)) list = list.slice(1);
  return list;
}

/** Reads a request body, giving up as soon as it is too big. */
export async function readLimited(body: ReadableStream<Uint8Array> | null, maxBytes: number): Promise<string | null> {
  if (!body) return "";
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
}
