import { runScheduled } from "@/lib/reports/send";

export const dynamic = "force-dynamic";
// Next.js hands out an expired answer once before refreshing it. A job that runs
// once a day would then email yesterday's numbers, so it skips the cache.
export const fetchCache = "force-no-store";
export const maxDuration = 300;

export function GET(req: Request) {
  return runScheduled("afternoon", req);
}
