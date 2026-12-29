export type NewsRange = "today" | "week";

/** Anything unexpected in the address falls back to today. */
export function parseRange(params: Record<string, string | string[] | undefined>): NewsRange {
  return params.range === "week" ? "week" : "today";
}
