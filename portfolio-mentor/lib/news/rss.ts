export interface RssItem {
  title: string;
  url: string;
  publisher: string;
  publishedAt: string;
}

const NAMED: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", pound: "£", euro: "€",
  ndash: "–", mdash: "—", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", hellip: "…",
};

/** One pass only, so "&amp;lt;" becomes "&lt;" and not "<". Unknown entities are left as they are. */
export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, e: string) => {
    if (e[0] !== "#") return NAMED[e.toLowerCase()] ?? whole;
    const code = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });
}

function field(item: string, tag: string): string {
  const raw = item.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "i"))?.[1] ?? "";
  return decodeEntities(raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")).replace(/\s+/g, " ").trim();
}

/** Tolerant RSS reader. Items without a title, link or readable date are skipped. */
export function parseRss(xml: string): RssItem[] {
  const out: RssItem[] = [];
  for (const m of xml.slice(0, 2_000_000).matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)) {
    const item = m[1]!;
    const time = Date.parse(field(item, "pubDate"));
    const url = field(item, "link");
    const publisher = field(item, "source");
    let title = field(item, "title");
    // Google News writes titles as "Headline - Publisher".
    if (publisher && title.endsWith(` - ${publisher}`)) title = title.slice(0, -(publisher.length + 3)).trim();
    if (!title || !url || Number.isNaN(time)) continue;
    out.push({ title, url, publisher: publisher || "Google News", publishedAt: new Date(time).toISOString() });
  }
  return out;
}

export function googleNewsUrl(query: string, days: 1 | 7): string {
  const params = new URLSearchParams({ q: `${query} when:${days}d`, hl: "en-GB", gl: "GB", ceid: "GB:en" });
  return `https://news.google.com/rss/search?${params}`;
}
