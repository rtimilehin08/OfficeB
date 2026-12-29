import type { Metadata } from "next";
import Link from "next/link";
import { Notes } from "@/components/Notes";
import { PortfolioError } from "@/components/PortfolioError";
import { pairHoldings } from "@/lib/agent/rules";
import { loadContext, type PortfolioContext } from "@/lib/context";
import type { NewsDigest, NewsItem, Tone } from "@/lib/contracts";
import { getNews } from "@/lib/news";
import { moneyAtStake, moneyBySymbol, sectionFor, touched, type Section } from "@/lib/news/impact";
import { parseRange } from "@/lib/news/view";
import styles from "./news.module.css";

export const dynamic = "force-dynamic";
// The first visit after new stories arrive waits for the AI.
export const maxDuration = 180;
export const metadata: Metadata = { title: "News · Portfolio Mentor" };

const TONES: Record<Tone, { title: string; sign: string; colour: string }> = {
  bullish: { title: "Good news (bullish)", sign: "▲", colour: "up" },
  bearish: { title: "Bad news (bearish)", sign: "▼", colour: "down" },
  neutral: { title: "No clear effect (neutral)", sign: "●", colour: "muted" },
};

const WRITTEN_BY: Record<NewsDigest["taggedBy"], string> = {
  ai: "AI wrote the explanations from the headlines. It can be wrong, so open a story before acting on it.",
  keywords: "A simple word check of the headlines sorted these stories. It can misread them, so open a story before acting on it.",
  sample: "These stories are made up to show how the page works.",
};

function when(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", {
    weekday: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London",
  });
}

function Story({ item, stake }: { item: NewsItem; stake?: string }) {
  return (
    <li className={styles.story}>
      <div className={styles.about}>
        <strong>{item.symbol ?? "World"}</strong>
        <span className="muted small-text">{item.publisher} · <time dateTime={item.publishedAt}>{when(item.publishedAt)}</time></span>
      </div>
      <a className={styles.title} href={item.url} target="_blank" rel="noopener noreferrer">{item.title}</a>
      <p className={styles.line}><strong>For you:</strong> {item.reason}</p>
      {item.knockOn && <p className={styles.line}><strong>Knock-on:</strong> {item.knockOn}</p>}
      {stake && <p className={`muted ${styles.line}`}>{stake}</p>}
    </li>
  );
}

function ToneSection({ tone, section, stakes, empty }: {
  tone: Tone; section: Section; stakes: ReadonlyMap<string, string>; empty: string;
}) {
  const { title, sign, colour } = TONES[tone];
  // The money line shows once for each holding, on its first story.
  const first = new Set<string>();
  const list = (items: NewsItem[], withStake: boolean) => (
    <ul className={`card ${styles.list}`}>
      {items.map((i) => {
        const stake = withStake && i.symbol && !first.has(i.symbol) ? stakes.get(i.symbol) : undefined;
        if (i.symbol) first.add(i.symbol);
        return <Story key={i.id} item={i} stake={stake} />;
      })}
    </ul>
  );
  return (
    <section>
      <h2 className={colour}><span aria-hidden="true">{sign}</span> {title}</h2>
      {section.shown.length === 0 ? <p className="muted">{empty}</p> : list(section.shown, true)}
      {section.more.length > 0 && (
        <details className={styles.more}>
          <summary>{section.more.length} more</summary>
          {list(section.more, false)}
        </details>
      )}
    </section>
  );
}

function Touched({ tone, news, weights }: { tone: "bullish" | "bearish"; news: NewsDigest; weights: ReadonlyMap<string, number> }) {
  const { symbols, percent } = touched(news.company, tone, weights);
  const { sign, colour } = TONES[tone];
  const word = tone === "bullish" ? "Good news" : "Bad news";
  return (
    <p className={styles.line}>
      <strong className={colour}><span aria-hidden="true">{sign}</span> {word}:</strong>{" "}
      {symbols.length === 0
        ? "none for your holdings."
        : `${symbols.slice(0, 6).join(", ")}${symbols.length > 6 ? ` and ${symbols.length - 6} more` : ""}. ${symbols.length === 1 ? "That is" : "Together they are"} ${percent.toFixed(0)}% of your money.`}
    </p>
  );
}

export default async function NewsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const range = parseRange(await searchParams);
  let ctx: PortfolioContext;
  try {
    ctx = await loadContext();
  } catch (err) {
    return <PortfolioError title="News" error={err} />;
  }

  const news = await getNews(ctx, range === "week" ? 7 : 1);
  const all = [...news.company, ...news.world];
  const currency = ctx.snapshot.summary.currency;
  const owned = [...moneyBySymbol(pairHoldings(ctx))];
  const weights = new Map(owned.map(([symbol, m]) => [symbol, m.weightPercent]));
  const stakes = new Map(owned.map(([symbol, m]) => [symbol, moneyAtStake(m, currency)]));
  const bullish = sectionFor(all, "bullish", weights);
  // A holding with both good and bad news shows its money line in the first section only.
  const shownAbove = new Set(bullish.shown.map((i) => i.symbol));
  const otherStakes = new Map([...stakes].filter(([symbol]) => !shownAbove.has(symbol)));
  const period = range === "week" ? "in the last 7 days" : "in the last 24 hours";
  const none = (what: string) => (news.source === "unavailable" ? "News is not available right now." : `No clear ${what} ${period}.`);
  const neutral = sectionFor(all, "neutral", weights, 0).more;

  return (
    <>
      <header className="page-head">
        <h1>News</h1>
        <nav className={styles.switch} aria-label="Time range">
          <Link href="/news" aria-current={range === "today" ? "page" : undefined}>Today</Link>
          <Link href="/news?range=week" aria-current={range === "week" ? "page" : undefined}>This week</Link>
        </nav>
      </header>
      <Notes source={news.source} notes={news.notes} />

      {news.source !== "unavailable" && (
        <div className="card">
          <strong>In short</strong>
          <Touched tone="bullish" news={news} weights={weights} />
          <Touched tone="bearish" news={news} weights={weights} />
          <p className={`muted small-text ${styles.line}`}>
            Stories {period}. New ones load by themselves through the day.
          </p>
        </div>
      )}

      <ToneSection tone="bullish" section={bullish} stakes={stakes} empty={none("good news")} />
      <ToneSection tone="bearish" section={sectionFor(all, "bearish", weights)} stakes={otherStakes} empty={none("bad news")} />

      {neutral.length > 0 && (
        <details className={styles.more}>
          <summary>{neutral.length} {neutral.length === 1 ? "story" : "stories"} with no clear effect</summary>
          <ul className={`card ${styles.list}`}>
            {neutral.map((i) => <Story key={i.id} item={i} />)}
          </ul>
        </details>
      )}

      <footer className="muted foot">
        {all.length > 0 && `${WRITTEN_BY[news.taggedBy]} `}
        {news.source === "live" && "Headlines from Finnhub and Google News. "}Not financial advice.
      </footer>
    </>
  );
}
