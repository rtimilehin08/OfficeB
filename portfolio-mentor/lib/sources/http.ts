/** A source that did not answer properly. The message never holds a URL, because URLs carry keys. */
export class SourceError extends Error {
  readonly status?: number;
  constructor(sourceName: string, status?: number) {
    super(status ? `${sourceName} returned an error (${status}).` : `${sourceName} did not answer.`);
    this.status = status;
  }
}

export interface FetchOptions {
  sourceName: string;
  /** Seconds to reuse an answer. */
  revalidate: number;
  headers?: Record<string, string>;
  timeoutMs?: number;
}

/**
 * Next.js hands out an expired answer once more while it fetches a new one, so the first visit of the
 * day would show yesterday's news. The part after # changes every period and is never sent to the
 * server. It only gives Next.js a new cache entry, so nothing older than the period is shown.
 */
export function freshUrl(url: string, seconds: number, now = Date.now()): string {
  return `${url}#${Math.floor(now / (seconds * 1000))}`;
}

export async function fetchText(url: string, o: FetchOptions): Promise<string> {
  let res: Response;
  try {
    res = await fetch(freshUrl(url, o.revalidate), {
      headers: o.headers,
      next: { revalidate: o.revalidate },
      signal: AbortSignal.timeout(o.timeoutMs ?? 8_000),
    } as RequestInit);
  } catch {
    throw new SourceError(o.sourceName);
  }
  if (!res.ok) throw new SourceError(o.sourceName, res.status);
  try {
    return await res.text();
  } catch {
    throw new SourceError(o.sourceName);
  }
}

export async function fetchJson<T>(url: string, o: FetchOptions): Promise<T> {
  const text = await fetchText(url, o);
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new SourceError(o.sourceName);
  }
}

/** Runs fn over items, a few at a time. A failed item becomes null, so one bad stock never sinks a page. */
export async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T) => Promise<R>,
): Promise<(R | null)[]> {
  const out: (R | null)[] = new Array(items.length).fill(null);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      try {
        out[i] = await fn(items[i]!);
      } catch {
        out[i] = null;
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

/** Returns the link only if it is a normal web address, so a feed cannot slip in a script link. */
export function safeUrl(url: unknown): string | null {
  if (typeof url !== "string") return null;
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:" ? u.href : null;
  } catch {
    return null;
  }
}
