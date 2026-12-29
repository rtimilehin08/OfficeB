// Shapes shared between features. Each feature owns one loader that returns one of these.
// "sample" is used only while the portfolio itself is sample data, so made-up numbers
// never appear next to a real account. "unavailable" means a key is missing or a source failed.
export type DataSource = "live" | "sample" | "unavailable";

export type Tone = "bullish" | "bearish" | "neutral";

export interface NewsItem {
  id: string;
  /** Holding the story is about. Null for world and economy news. */
  symbol: string | null;
  title: string;
  url: string;
  publisher: string;
  publishedAt: string;
  tone: Tone;
  /** One plain-English line: why it is good or bad for the holding. */
  reason: string;
  /** What it could lead to next, for the owner's other holdings. Null when nothing useful can be said. */
  knockOn: string | null;
}

export interface NewsDigest {
  source: DataSource;
  days: number;
  taggedBy: "ai" | "keywords" | "sample";
  company: NewsItem[];
  world: NewsItem[];
  /** Plain-English problems worth showing, such as a source that did not answer. */
  notes: string[];
}

export interface Fundamentals {
  source: DataSource;
  symbol: string;
  name: string;
  sector: string | null;
  currency: string;
  price: number | null;
  dayChangePercent: number | null;
  marketCapMillions: number | null;
  pe: number | null;
  priceToSales: number | null;
  priceToBook: number | null;
  /** All growth, margin and yield fields are percentages: 12.5 means 12.5%. */
  revenueGrowth: number | null;
  epsGrowth: number | null;
  netMargin: number | null;
  debtToEquity: number | null;
  dividendYield: number | null;
  week52High: number | null;
  week52Low: number | null;
  analysts: { buy: number; hold: number; sell: number } | null;
}

export interface InsiderActivity {
  symbol: string;
  /** Open-market buys and sells by company insiders over the last 90 days. */
  buys: number;
  sells: number;
  netShares: number;
  latest: string | null;
}

export interface EarningsEvent {
  symbol: string;
  name: string;
  /** YYYY-MM-DD */
  date: string;
  time: "before open" | "after close" | null;
  epsEstimate: number | null;
  epsActual: number | null;
  /** In whole currency units. */
  revenueEstimate: number | null;
  revenueActual: number | null;
}

export interface EarningsCalendar {
  source: DataSource;
  upcoming: EarningsEvent[];
  recent: EarningsEvent[];
  notes: string[];
}

export interface Trend {
  symbol: string;
  name: string;
  price: number | null;
  day: number | null;
  week: number | null;
  month: number | null;
  /** Closing prices, oldest first, for a sparkline. */
  points: number[];
}

export interface MarketsSnapshot {
  source: DataSource;
  fearGreed: {
    score: number;
    rating: string;
    weekAgo: number | null;
    monthAgo: number | null;
    /** "cnn" is the published index. "estimate" is our own stand-in when CNN does not answer. */
    from: "cnn" | "estimate" | "sample";
  } | null;
  indexes: Trend[];
  /** Sorted by one-month change, strongest first. */
  sectors: Trend[];
  notes: string[];
}

export type Action = "buy" | "hold" | "sell";

export interface Suggestion {
  symbol: string;
  name: string;
  action: Action;
  /** A hold that is not "low" has something worth a look. */
  urgency: "high" | "normal" | "low";
  headline: string;
  /** Plain-English facts behind the suggestion, each with its number. */
  reasons: string[];
}

export interface AgentReport {
  source: DataSource;
  suggestions: Suggestion[];
  notes: string[];
}

export interface StockPick {
  symbol: string;
  name: string;
  sector: string;
  why: string[];
  risk: string;
}

export interface ChatMessage {
  role: "user" | "assistant";
  text: string;
}
