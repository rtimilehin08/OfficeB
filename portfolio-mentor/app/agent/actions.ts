"use server";

import { cookies } from "next/headers";
import { MONTHLY_COOKIE, readMonthly } from "@/lib/agent/plan";

/** Remembers the monthly amount on this device only. Setting a cookie already redraws the page, and
 * revalidatePath would also drop the saved Trading 212 and Forex Factory answers, which are rate limited. */
export async function saveMonthly(form: FormData) {
  const amount = readMonthly(form.get("monthly"));
  (await cookies()).set(MONTHLY_COOKIE, String(amount), { maxAge: 31_536_000, httpOnly: true, sameSite: "lax", path: "/" });
}
