// Pure helpers for the password gate in proxy.ts.

/** Paths that stay public so "Add to Home Screen" can fetch the icon and manifest. */
const PUBLIC_PATHS = new Set(["/icon.svg", "/manifest.webmanifest"]);

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.has(pathname) || pathname.startsWith("/_next/static/");
}

/** Returns the password from a Basic auth header, or null if the header is missing or malformed. */
export function passwordFromHeader(header: string | null): string | null {
  if (!header || header.slice(0, 6).toLowerCase() !== "basic ") return null;
  try {
    const bytes = Uint8Array.from(atob(header.slice(6).trim()), (c) => c.charCodeAt(0));
    const decoded = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    const colon = decoded.indexOf(":");
    return colon === -1 ? null : decoded.slice(colon + 1);
  } catch {
    return null;
  }
}

/** String comparison whose running time does not depend on where, or whether, the inputs differ. */
export function safeEqual(a: string, b: string): boolean {
  const len = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < len; i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

export function isAuthorized(header: string | null, password: string): boolean {
  const given = passwordFromHeader(header);
  return given !== null && safeEqual(given, password);
}

/** Scheduled jobs carry "Bearer CRON_SECRET", which Vercel adds by itself. */
export function isCronAuthorized(header: string | null, secret: string | undefined): boolean {
  const s = secret?.trim();
  return Boolean(s) && header !== null && safeEqual(header, `Bearer ${s}`);
}

/** The secret part of the calendar link, made from the app password so there is nothing extra to set up. */
export async function calendarToken(password: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(password), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode("portfolio-mentor-calendar")));
  return Array.from(sig, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Browsers resend the site password on their own, even for a request another website starts.
 * Routes that do something (send an email, spend AI quota) must check this first.
 */
export function isSameOrigin(headers: Headers): boolean {
  const site = headers.get("sec-fetch-site");
  if (site) return site === "same-origin";
  const origin = headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).host === headers.get("host");
  } catch {
    return false;
  }
}
