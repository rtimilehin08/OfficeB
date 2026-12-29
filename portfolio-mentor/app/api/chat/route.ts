import { cookies } from "next/headers";
import { answer } from "@/lib/agent/chat";
import { MAX_BODY_BYTES, parseMessages, readLimited } from "@/lib/agent/messages";
import { MONTHLY_COOKIE, readMonthly } from "@/lib/agent/plan";
import { isSameOrigin } from "@/lib/auth";
import { loadContext } from "@/lib/context";
import { Trading212Error } from "@/lib/trading212";

export const dynamic = "force-dynamic";
export const maxDuration = 180;

const fail = (status: number, error: string) => Response.json({ error }, { status });

export async function POST(req: Request) {
  if (!isSameOrigin(req.headers)) return fail(403, "Please use the chat box in the app.");

  let messages;
  try {
    const body = await readLimited(req.body, MAX_BODY_BYTES);
    if (body === null) return fail(413, "That message is too long. Try a shorter one.");
    messages = parseMessages(JSON.parse(body));
  } catch {
    messages = null;
  }
  if (!messages) return fail(400, "That message could not be read. Try a shorter one.");

  try {
    return Response.json(await answer(await loadContext(), messages, readMonthly((await cookies()).get(MONTHLY_COOKIE)?.value)));
  } catch (err) {
    return fail(502, err instanceof Trading212Error ? err.message : "Something went wrong. Try again soon.");
  }
}
