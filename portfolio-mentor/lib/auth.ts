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
