import type { ChatMessage } from "../contracts.ts";
import type { StockRef } from "../stocks.ts";

export interface Mention {
  symbol: string;
  name: string;
  /** Null when the owner does not hold it. */
  ref: StockRef | null;
}

export const MAX_MENTIONS = 4;

// Popular US shares people call by name. Others can be asked about by ticker, in capitals.
const KNOWN: Record<string, string> = {
  apple: "AAPL", microsoft: "MSFT", nvidia: "NVDA", amazon: "AMZN", google: "GOOGL", alphabet: "GOOGL",
  meta: "META", facebook: "META", tesla: "TSLA", netflix: "NFLX", amd: "AMD", intel: "INTC", broadcom: "AVGO",
  palantir: "PLTR", oracle: "ORCL", salesforce: "CRM", adobe: "ADBE", uber: "UBER", disney: "DIS", nike: "NKE",
  "coca cola": "KO", coke: "KO", pepsi: "PEP", mcdonalds: "MCD", starbucks: "SBUX", walmart: "WMT", costco: "COST",
  jpmorgan: "JPM", visa: "V", mastercard: "MA", paypal: "PYPL", coinbase: "COIN", boeing: "BA", pfizer: "PFE",
  "eli lilly": "LLY", "johnson & johnson": "JNJ", exxon: "XOM", chevron: "CVX", spotify: "SPOT", airbnb: "ABNB",
  berkshire: "BRK.B", "berkshire hathaway": "BRK.B", micron: "MU", qualcomm: "QCOM", arm: "ARM",
};

// Capitals that are not tickers in an ordinary question.
const NOT_TICKERS = new Set(
  ("A I AI AM AN AND ANY ARE AS AT BE BUY CAN CEO CFO DAY DO EPS ETF ETFS EU FED FOR FTSE GBP GDP GO HAS HOLD HOW IF IN IS ISA IT " +
    "LSE ME MY NEWS NO NOT NOW NYSE OF OK ON OR OUT PE PEG PLC PNL ROI SELL SEC SO THE TO TRIM UK UP US USA USD VS WAS WE WHAT WHEN WHY YES YOU").split(" "),
);
const PLAIN_WORDS = new Set("ALLY CASH COST EAST FAST HOLD HOPE LAND LIFE LOVE NEWS NICE OPEN PLAY REAL RIDE SAFE TELL TRIM".split(" "));
const TOO_GENERAL = new Set("advanced american bank british first general global international invesco ishares national united vanguard".split(" "));

const normal = (s: string) => ` ${s.toLowerCase().replace(/['’.]/g, "").replace(/[^\p{L}\p{N}&]+/gu, " ").trim()} `;
const LEGAL = new Set("holding holdings incorporated inc corporation corp company co plc ltd limited group".split(" "));
const shortName = (name: string) => {
  const words = normal(name).trim().split(" ");
  while (words.length > 1 && LEGAL.has(words.at(-1)!)) words.pop();
  return words.join(" ");
};

/** Finds the stocks a question is about, owned ones by ticker or name, others by popular name or capital ticker. */
export function findMentions(question: string, refs: StockRef[]): Mention[] {
  const text = normal(question);
  const found: { at: number; mention: Mention }[] = [];
  const add = (at: number, mention: Mention) => {
    if (!found.some((f) => f.mention.symbol === mention.symbol)) found.push({ at, mention });
  };

  // One shouted sentence would make every word look like a ticker.
  const shouting = question.length > 12 && question === question.toUpperCase();
  const capitals = [...question.matchAll(/(?<![\p{L}\p{N}.])\$?([A-Z]{1,5}(?:\.[A-Z])?)(?![\p{L}\p{N}])/gu)];

  const names = refs.map((r) => shortName(r.name));
  refs.forEach((ref, i) => {
    const own = { symbol: ref.symbol, name: ref.name, ref };
    const code = capitals.find((m) => m[1] === ref.symbol && !(shouting && NOT_TICKERS.has(ref.symbol)));
    if (code) return add(code.index, own);
    const word = names[i]!.split(" ")[0]!;
    const unique = names.filter((n) => n.split(" ")[0] === word).length === 1;
    const labels = [names[i]!];
    if (word.length >= 5 && unique && !TOO_GENERAL.has(word)) labels.push(word);
    if (ref.symbol.length >= 4 && !PLAIN_WORDS.has(ref.symbol)) labels.push(ref.symbol.toLowerCase());
    for (const label of labels) {
      const at = label ? text.indexOf(` ${label} `) : -1;
      if (at >= 0) return add(at, own);
    }
  });

  const owned = new Set(refs.map((r) => r.symbol));
  for (const [label, symbol] of Object.entries(KNOWN)) {
    const at = text.indexOf(` ${label} `);
    if (at < 0) continue;
    const own = refs.find((r) => r.finnhub === symbol || (symbol === "GOOGL" && r.finnhub === "GOOG"));
    add(at, own ? { symbol: own.symbol, name: own.name, ref: own } : { symbol, name: symbol, ref: null });
  }
  if (!shouting)
    for (const m of capitals) {
      const symbol = m[1]!;
      if (!owned.has(symbol) && (m[0].startsWith("$") || (symbol.length > 1 && !NOT_TICKERS.has(symbol))))
        add(m.index, { symbol, name: symbol, ref: null });
    }

  return found.sort((a, b) => a.at - b.at).slice(0, MAX_MENTIONS).map((f) => f.mention);
}

/** Stocks in the latest question. "Why is it falling?" looks back at the question before. */
export function questionMentions(messages: ChatMessage[], refs: StockRef[]): Mention[] {
  const asked = messages.filter((m) => m.role === "user").map((m) => m.text);
  const latest = asked.at(-1) ?? "";
  const now = findMentions(latest, refs);
  if (now.length || !/\b(it|its|they|them|their|this|that|those|these)\b/i.test(latest)) return now;
  return findMentions(asked.at(-2) ?? "", refs);
}
