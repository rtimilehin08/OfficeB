import type { Metadata } from "next";
import Link from "next/link";
import { Notes } from "@/components/Notes";
import { PortfolioError } from "@/components/PortfolioError";
import { getCalendar } from "@/lib/calendar";
import { googleLink, monthCells, parseMonth, shiftMonth, type CalendarEvent } from "@/lib/calendar/parse";
import { loadContext } from "@/lib/context";
import { addDays, londonToday } from "@/lib/earnings/dates";
import styles from "./calendar.module.css";

export const dynamic = "force-dynamic";
export const maxDuration = 180;
export const metadata: Metadata = { title: "Calendar · Portfolio Mentor" };

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
// The address Tradays' own widget code opens. Framing it directly keeps their script off our page,
// and allow-same-origin gives it only its own site's storage, so it can't read the portfolio.
const TRADAYS_WIDGET = "https://www.tradays.com/en/economic-calendar/widget?mode=2&dateFormat=DMY";
const KIND = { economy: "Economy", holiday: "Holiday", earnings: "Your company" };
const MARK = { economy: "E", holiday: "H", earnings: "R" };
const show = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });

function Event({ event: e }: { event: CalendarEvent }) {
  const meaning = (
    <>
      <p className={styles.line}>{e.what}</p>
      <p className={styles.line}><strong>For you:</strong> {e.effect}</p>
    </>
  );
  return (
    <li className={styles.event}>
      <div className={styles.top}>
        <span className={`${styles.tag} ${styles[e.kind]}`}>{e.importance === "high" ? `${KIND[e.kind]}, big` : KIND[e.kind]}</span>
        <span className="muted small-text">{e.place}{e.time && ` · ${e.time}`}</span>
      </div>
      <strong>{e.title}</strong>
      {(e.forecast || e.previous) && (
        <p className={styles.line}>
          {e.forecast && <>Experts expect <strong>{e.forecast}</strong>. </>}
          {e.previous && <>Last time <strong>{e.previous}</strong>.</>}
        </p>
      )}
      {e.importance === "high" ? meaning : (
        <details className={styles.more}><summary>What it means</summary>{meaning}</details>
      )}
      <a className="small-text" href={googleLink(e)} target="_blank" rel="noopener noreferrer" aria-label={`Add ${e.title} to Google Calendar`}>
        Add to Google Calendar
      </a>
    </li>
  );
}

function Days({ events, today }: { events: CalendarEvent[]; today: string }) {
  return (
    <>
      {[...Map.groupBy(events, (e) => e.date)].map(([date, list]) => (
        <div key={date} id={`d-${date}`} className={styles.day}>
          <h3>{date === today ? "Today, " : ""}{show(date, { weekday: "long", day: "numeric", month: "long" })}</h3>
          <ul className={`card ${styles.events}`}>{list.map((e) => <Event key={e.id} event={e} />)}</ul>
        </div>
      ))}
    </>
  );
}

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const today = londonToday();
  const month = parseMonth((await searchParams).month, today);
  let ctx;
  try {
    ctx = await loadContext();
  } catch (error) {
    return <PortfolioError title="Calendar" error={error} />;
  }
  const { source, events, notes } = await getCalendar(ctx);
  const isNow = month === today.slice(0, 7);
  const inMonth = events.filter((e) => e.date.startsWith(month));
  // Late in a month the next two weeks still show, so the list is never nearly empty.
  const list = isNow ? events.filter((e) => e.date >= today && (e.date.startsWith(month) || e.date <= addDays(today, 14))) : inMonth;
  const earlier = isNow ? inMonth.filter((e) => e.date < today) : [];

  return (
    <>
      <header className="page-head">
        <h1>Calendar</h1>
      </header>
      <p className="lead">Days when prices could jump: economy news, interest rate decisions and results from your companies. Times are UK time.</p>
      <Notes source={source} notes={notes} />

      <section className="card">
        <div className={styles.month}>
          <Link href={`/calendar?month=${shiftMonth(month, -1)}`} aria-label="Month before">←</Link>
          <strong>{show(`${month}-01`, { month: "long", year: "numeric" })}</strong>
          <Link href={`/calendar?month=${shiftMonth(month, 1)}`} aria-label="Next month">→</Link>
        </div>
        <div className={styles.grid}>
          {WEEKDAYS.map((d) => <div key={d} className="muted small-text" aria-hidden="true">{d}</div>)}
          {monthCells(month, events).map((c, i) => {
            if (!c) return <div key={i} />;
            const kinds = [...new Set(c.events.map((e) => e.kind))];
            const className = `${styles.cell} ${c.date === today ? styles.today : ""}`;
            return kinds.length === 0 ? (
              <div key={c.date} className={className}>{c.day}</div>
            ) : (
              <a key={c.date} className={`${className} ${styles.busy}`} href={`#d-${c.date}`} aria-label={`${show(c.date, { day: "numeric", month: "long" })}: ${c.events.map((e) => e.title).join(", ")}`}>
                {c.day}
                <span className={styles.marks} aria-hidden="true">
                  {kinds.map((k) => <span key={k} className={styles[k]}>{MARK[k]}</span>)}
                </span>
              </a>
            );
          })}
        </div>
        <p className={`muted small-text ${styles.line}`}>
          E is economy news. R is results from your companies. H is a holiday. Press a day to see it below.
        </p>
      </section>

      <section>
        <h2>{isNow ? "Coming up" : "This month"}</h2>
        {list.length === 0 && <p className="muted">No big days here yet.</p>}
        <Days events={list} today={today} />
        {earlier.length > 0 && (
          <details className={styles.more}><summary>Earlier this month</summary><Days events={earlier} today={today} /></details>
        )}
        <p className="muted small-text">
          Detailed economy news covers this week only. Later months show interest rate decisions and your companies&apos; results.
        </p>
      </section>

      <section>
        <h2>Full economic calendar with results</h2>
        <iframe
          className={styles.widget} src={TRADAYS_WIDGET} title="Tradays economic calendar" loading="lazy"
          sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox" referrerPolicy="no-referrer"
        />
        <p className="muted small-text">
          Shown by <a href="https://www.tradays.com/en/economic-calendar" target="_blank" rel="noopener noreferrer">Tradays</a>, part of the{" "}
          <a href="https://www.mql5.com/" target="_blank" rel="noopener nofollow noreferrer">MQL5 Algo Trading Community</a>. It can&apos;t see your portfolio.
        </p>
      </section>

      <footer className="muted foot">
        {source === "live" && (
          <>
            This week&apos;s economy dates and forecasts from{" "}
            <a href="https://www.forexfactory.com/calendar" target="_blank" rel="noopener noreferrer">Forex Factory</a>, for your own use only.{" "}
          </>
        )}
        Interest rate dates from the US Federal Reserve and the Bank of England. Dates can change. Not financial advice.
      </footer>
    </>
  );
}
