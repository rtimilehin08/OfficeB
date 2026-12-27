// Pure helpers for the password gate in proxy.ts.

/** Paths that stay public so "Add to Home Screen" can fetch the icon and manifest. */
const PUBLIC_PATHS = new Set(["/icon.svg", "/manifest.webmanifest"]);

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.has(pathname) || pathname.startsWith("/_next/static/");
}

/** Returns the password from a Basic auth header, or null if the header is missing or malformed. */
export function passwordFromHeader(header: string | null): string | null {
  if (!header || !header.startsWith("Basic ")) return null;
  try {
    const bytes = Uint8Array.from(atob(header.slice(6).trim()), (c) => c.charCodeAt(0));
    const decoded = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    const colon = decoded.indexOf(":");
    return colon === -1 ? null : decoded.slice(colon + 1);
  } catch {
    return null;
  }
}

/** Constant-time string comparison. */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function isAuthorized(header: string | null, password: string): boolean {
  const given = passwordFromHeader(header);
  return given !== null && safeEqual(given, password);
}
