import type { Metadata } from "next";
import Link from "next/link";
import { Notes } from "@/components/Notes";
import { PortfolioError } from "@/components/PortfolioError";
import { loadContext, type PortfolioContext } from "@/lib/context";
import type { NewsDigest, NewsItem, Tone } from "@/lib/contracts";
import { getNews } from "@/lib/news";
import { countTones, groupByHolding, parseView, viewHref } from "@/lib/news/view";
import styles from "./news.module.css";

export const dynamic = "force-dynamic";
// The first visit after new stories arrive waits for the AI.
export const maxDuration = 180;
export const metadata: Metadata = { title: "News · Portfolio Mentor" };

const TONES: { tone: Tone; label: string; sign: string; meaning: string; colour: string }[] = [
  { tone: "bullish", label: "Bullish", sign: "▲", meaning: "likely good for the price", colour: "up" },
  { tone: "bearish", label: "Bearish", sign: "▼", meaning: "likely bad for the price", colour: "down" },
  { tone: "neutral", label: "Neutral", sign: "●", meaning: "unclear or mixed", colour: "muted" },
];

const TAGGED_BY: Record<NewsDigest["taggedBy"], string> = {
  ai: "Labels were written by AI from the headlines. It can be wrong, so open a story before acting on it.",
  keywords: "Labels come from a simple keyword check of the headlines, not AI. It can misread them, so open a story before acting on it.",
  sample: "These stories and labels are made up to show how the page works.",
};

function when(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", {
    weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London",
  });
}

function Story({ item }: { item: NewsItem }) {
  const t = TONES.find((x) => x.tone === item.tone)!;
  return (
    <li className={styles.story}>
      <span className={`${styles.badge} ${t.colour}`}>
        <span aria-hidden="true">{t.sign}</span> {t.label}
      </span>
      <a className={styles.title} href={item.url} target="_blank" rel="noopener noreferrer">
        {item.title}
      </a>
      <p className={styles.reason}>{item.reason}</p>
      <div className={`muted ${styles.meta}`}>
        {item.publisher} · <time dateTime={item.publishedAt}>{when(item.publishedAt)}</time>
      </div>
    </li>
  );
}

export default async function NewsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const view = parseView(await searchParams);
  let ctx: PortfolioContext;
  try {
    ctx = await loadContext();
  } catch (err) {
    return <PortfolioError title="News" error={err} />;
  }

  const news = await getNews(ctx, view.range === "week" ? 7 : 1);
  const all = [...news.company, ...news.world];
  const counts = countTones(all);
  const shown = (items: NewsItem[]) => items.filter((i) => !view.tone || i.tone === view.tone);
  const groups = groupByHolding(shown(news.company));
  const world = shown(news.world);
  const names = new Map(ctx.refs.map((r) => [r.symbol, r.name]));
  const period = view.range === "week" ? "the last 7 days" : "the last 24 hours";
  const empty = (what: string) =>
    news.source === "unavailable"
      ? "News is not available right now."
      : `No ${view.tone ? `${view.tone} ` : ""}${what} in ${period}.`;

  return (
    <>
      <header className="page-head">
        <h1>News</h1>
        <nav className={styles.switch} aria-label="Time range">
          {(["today", "week"] as const).map((range) => (
            <Link key={range} href={viewHref({ ...view, range })} aria-current={view.range === range ? "page" : undefined}>
              {range === "today" ? "Today" : "This week"}
            </Link>
          ))}
        </nav>
      </header>
      <p className="lead">Stories about what you own from {period}, and whether each looks good or bad for the price.</p>
      <Notes source={news.source} notes={news.notes} />

      <nav className={styles.tones} aria-label="Filter by label">
        {TONES.map((t) => {
          const active = view.tone === t.tone;
          return (
            <Link
              key={t.tone}
              className={`tile ${styles.toneTile}`}
              href={viewHref({ ...view, tone: active ? null : t.tone })}
              aria-current={active ? "true" : undefined}
            >
              <span className={t.colour}>
                <span aria-hidden="true">{t.sign}</span> {t.label}
              </span>
              <span className="big">{counts[t.tone]}</span>
              <span className="label">{t.meaning}</span>
            </Link>
          );
        })}
      </nav>
      <p className="muted small-text">
        {view.tone ? (
          <>
            Showing {view.tone} stories only. <Link className={styles.link} href={viewHref({ ...view, tone: null })}>Show all</Link>
          </>
        ) : (
          "Tap a label to see only those stories."
        )}
      </p>
      {all.length > 0 && <p className="muted small-text">{TAGGED_BY[news.taggedBy]}</p>}

      <section>
        <h2>Your holdings</h2>
        {groups.length === 0 ? (
          <p className="muted">
            {ctx.refs.length === 0 ? "You have no holdings yet, so there is no company news." : empty("stories about your holdings")}
          </p>
        ) : (
          groups.map((g) => (
            <article key={g.symbol} className={`card ${styles.group}`}>
              <h3 className={styles.holding}>
                {g.symbol} <span className="muted name">{names.get(g.symbol)}</span>
              </h3>
              <ul className={styles.list}>
                {g.items.map((i) => <Story key={i.id} item={i} />)}
              </ul>
            </article>
          ))
        )}
      </section>

      <section>
        <h2>World and economy</h2>
        {world.length === 0 ? (
          <p className="muted">{empty("world stories")}</p>
        ) : (
          <div className="card">
            <ul className={styles.list}>
              {world.map((i) => <Story key={i.id} item={i} />)}
            </ul>
          </div>
        )}
      </section>

      <footer className="muted foot">
        {news.source === "live" && "Headlines from Finnhub and Google News. "}Links open in a new tab. Not financial advice.
      </footer>
    </>
  );
}
