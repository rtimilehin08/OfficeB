import { getFundamentals } from "../compare/index.ts";
import type { PortfolioContext } from "../context.ts";
import type { ChatMessage } from "../contracts.ts";
import { getEarnings } from "../earnings/index.ts";
import { getMarkets } from "../markets/index.ts";
import { getNews } from "../news/index.ts";
import { askAI, hasAI } from "../sources/ai.ts";
import { hasFinnhub } from "../sources/finnhub.ts";
import { mapLimit } from "../sources/http.ts";
import { buildContext, plainText, SYSTEM } from "./chat-context.ts";
import { rulesAnswer, type ChatFacts } from "./chat-rules.ts";
import { buildReport } from "./index.ts";
import { questionMentions, type Mention } from "./mentions.ts";
import { MAX_CHARS } from "./messages.ts";

export async function answer(ctx: PortfolioContext, messages: ChatMessage[]): Promise<{ text: string; by: "ai" | "rules" }> {
  const question = messages.at(-1)?.text ?? "";
  const facts = await gather(ctx, questionMentions(messages, ctx.refs));
  if (ctx.sample || !hasAI()) return { text: rulesAnswer(question, facts), by: "rules" };

  try {
    const history = messages.slice(0, -1);
    while (history[0]?.role === "assistant") history.shift(); // Gemini wants the person to speak first
    const text = plainText(
      await askAI({
        system: SYSTEM,
        messages: [...history, { role: "user", text: `<data>\n${buildContext(facts)}</data>\n\nMy question: ${question}` }],
        timeoutMs: 15_000,
      }),
    );
    if (text) return { text: text.slice(0, MAX_CHARS), by: "ai" };
  } catch {
    // The rules below still give a useful answer.
  }
  const note = "The AI did not answer, so this is a basic answer.\n\n";
  return { text: (note + rulesAnswer(question, facts)).slice(0, MAX_CHARS), by: "rules" };
}

async function gather(ctx: PortfolioContext, mentions: Mention[]): Promise<ChatFacts> {
  const [news, earnings, markets, fundamentals] = await Promise.all([
    getNews(ctx, 7),
    getEarnings(ctx),
    getMarkets(ctx.sample),
    mapLimit(mentions, 4, async ({ ref, symbol }) => {
      // Off the US list a short code can belong to a different US company, so owned stocks use their own code.
      const code = ctx.sample || !ref ? symbol : ref.finnhub;
      if (!code || (!ctx.sample && !hasFinnhub())) return null;
      const f = await getFundamentals(code, ctx.sample);
      return f.source === "unavailable" ? null : f;
    }),
  ]);
  const report = await buildReport(ctx, news, earnings);
  return {
    ctx, report, news, earnings, markets, now: new Date(),
    mentions: mentions.map((m, i) => ({ ...m, fundamentals: fundamentals[i] ?? null })),
  };
}
