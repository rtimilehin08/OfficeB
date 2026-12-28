import type { EarningsEvent } from "../contracts.ts";
import { addDays } from "./dates.ts";

const compact = (date: string) => date.replaceAll("-", "");

/** Big amounts in plain form, such as 39.3 billion. */
export function bigNumber(n: number): string {
  const abs = Math.abs(n);
  const [div, word] = abs >= 1e9 ? [1e9, " billion"] : abs >= 1e6 ? [1e6, " million"] : [1, ""];
  return `${(n / div).toLocaleString("en-GB", { maximumFractionDigits: 1 })}${word}`;
}

export function eventTitle(e: EarningsEvent, sample: boolean): string {
  return `${sample ? "SAMPLE: " : ""}${e.name} (${e.symbol}) earnings${e.time ? `, ${e.time}` : ""}`;
}

export function eventDetails(e: EarningsEvent): string {
  const lines = [`${e.name} publishes its quarterly results.`];
  if (e.time) lines.push(e.time === "before open" ? "Due before the US market opens." : "Due after the US market closes, in the UK evening.");
  if (e.epsEstimate !== null) lines.push(`Analysts expect a profit per share of ${e.epsEstimate.toFixed(2)}.`);
  if (e.revenueEstimate !== null) lines.push(`Analysts expect sales of ${bigNumber(e.revenueEstimate)}.`);
  lines.push("Dates can change. From Portfolio Mentor.");
  return lines.join("\n");
}

export function googleCalendarUrl(e: EarningsEvent, sample: boolean): string {
  const query = new URLSearchParams({
    action: "TEMPLATE",
    text: eventTitle(e, sample),
    dates: `${compact(e.date)}/${compact(addDays(e.date, 1))}`, // the end day is not included
    details: eventDetails(e),
  });
  return `https://calendar.google.com/calendar/render?${query}`;
}

function escapeText(s: string): string {
  return s
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ")
    .replace(/[\\;,]/g, "\\$&")
    .replace(/\n/g, "\\n");
}

/** RFC 5545 lines are at most 75 bytes. Longer ones continue on a new line that starts with a space. */
function fold(line: string): string {
  const enc = new TextEncoder();
  let out = "";
  let size = 0;
  for (const char of line) {
    const bytes = enc.encode(char).length;
    if (size + bytes > 75) {
      out += "\r\n ";
      size = 1;
    }
    out += char;
    size += bytes;
  }
  return out;
}

export function buildIcs(events: EarningsEvent[], sample: boolean, now: Date): string {
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Portfolio Mentor//Earnings//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${sample ? "SAMPLE: " : ""}Portfolio earnings`,
    ...events.flatMap((e) => [
      "BEGIN:VEVENT",
      `UID:earnings-${e.symbol.replace(/[^A-Za-z0-9.-]/g, "")}-${e.date}${sample ? "-sample" : ""}@portfolio-mentor`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${compact(e.date)}`,
      `DTEND;VALUE=DATE:${compact(addDays(e.date, 1))}`,
      `SUMMARY:${escapeText(eventTitle(e, sample))}`,
      `DESCRIPTION:${escapeText(eventDetails(e))}`,
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
    ]),
    "END:VCALENDAR",
  ];
  return lines.map((l) => `${fold(l)}\r\n`).join("");
}
