import { isCronAuthorized } from "../auth.ts";
import { loadContext } from "../context.ts";
import { hasEmail, sendEmailToOwner } from "../email.ts";
import { Trading212Error } from "../trading212.ts";
import { prepareEmail } from "./index.ts";
import type { ReportKind } from "./kinds.ts";

export const NO_GMAIL = "Gmail is not set up. Add GMAIL_ADDRESS and GMAIL_APP_PASSWORD in your hosting settings.";

/** A message safe to show. Mail and network errors can hold addresses or credentials, so they are never passed on. */
export function plainError(err: unknown): string {
  if (err instanceof Trading212Error) return err.message;
  const code = (err as { code?: unknown } | null)?.code;
  if (code === "EAUTH") {
    return "Gmail did not accept the sign-in. Check GMAIL_ADDRESS, and use an app password in GMAIL_APP_PASSWORD.";
  }
  return "The email could not be prepared or sent. Try again in a few minutes.";
}

/** Shared by the three scheduled jobs. The site password alone is not enough here. */
export async function runScheduled(kind: ReportKind, req: Request): Promise<Response> {
  if (!isCronAuthorized(req.headers.get("authorization"), process.env.CRON_SECRET)) {
    return Response.json({ sent: false, reason: "Not allowed." }, { status: 401 });
  }
  if (!hasEmail()) return Response.json({ sent: false, reason: NO_GMAIL });
  try {
    const ctx = await loadContext();
    if (ctx.sample) {
      return Response.json({ sent: false, reason: "The app is showing sample data, so scheduled emails are off." });
    }
    const prepared = await prepareEmail(kind, ctx);
    if (!prepared.email) return Response.json({ sent: false, reason: prepared.reason });
    await sendEmailToOwner(prepared.email);
    return Response.json({ sent: true });
  } catch (err) {
    return Response.json({ sent: false, reason: plainError(err) }, { status: 500 });
  }
}
