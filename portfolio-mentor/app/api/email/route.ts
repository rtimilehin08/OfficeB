import { isSameOrigin } from "@/lib/auth";
import { loadContext } from "@/lib/context";
import { hasEmail, sendEmailToOwner } from "@/lib/email";
import { prepareEmail } from "@/lib/reports";
import { isReportKind } from "@/lib/reports/kinds";
import { NO_GMAIL, plainError } from "@/lib/reports/send";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const COOLDOWN_MS = 30_000;
let lastSend = 0;

const refuse = (reason: string, status: number) => Response.json({ sent: false, reason }, { status });

/** Builds an email for the preview. Nothing is sent. */
export async function GET(req: Request) {
  if (!isSameOrigin(req.headers)) return refuse("Open this from the Reports page.", 403);
  const kind = new URL(req.url).searchParams.get("kind");
  if (!isReportKind(kind)) return refuse("Unknown email.", 400);
  try {
    const prepared = await prepareEmail(kind, await loadContext());
    if (!prepared.email) return Response.json({ reason: prepared.reason });
    return Response.json({ subject: prepared.email.subject, html: prepared.email.html });
  } catch (err) {
    return refuse(plainError(err), 500);
  }
}

export async function POST(req: Request) {
  if (!isSameOrigin(req.headers)) return refuse("Open this from the Reports page.", 403);
  const body: unknown = await req.json().catch(() => null);
  const kind = (body as { kind?: unknown } | null)?.kind;
  if (!isReportKind(kind)) return refuse("Unknown email.", 400);
  if (!hasEmail()) return refuse(NO_GMAIL, 409);
  const wait = lastSend + COOLDOWN_MS - Date.now();
  if (wait > 0) return refuse(`Please wait ${Math.ceil(wait / 1000)} seconds before sending another.`, 429);
  lastSend = Date.now();
  try {
    const prepared = await prepareEmail(kind, await loadContext());
    if (!prepared.email) return Response.json({ sent: false, reason: prepared.reason });
    await sendEmailToOwner(prepared.email);
    return Response.json({ sent: true });
  } catch (err) {
    return refuse(plainError(err), 500);
  }
}
