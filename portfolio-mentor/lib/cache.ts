import { unstable_cache } from "next/cache";

/** Reuses fn's result for a number of seconds. Everything that changes the result must be in key. */
export function cached<T>(key: string[], seconds: number, fn: () => Promise<T>): Promise<T> {
  return unstable_cache(fn, key, { revalidate: seconds })();
}
