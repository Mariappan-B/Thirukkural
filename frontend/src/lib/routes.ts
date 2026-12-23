/**
 * Route visibility rules shared by the Next.js middleware (server-side cookie
 * gate) and the AppShell client guard (live session check).
 *
 * `/` is the only public application page. Authentication pages `/login` and
 * `/register` remain public. Every reading/dashboard route is private.
 */
export const PRIVATE_APP_PREFIXES = [
  '/journey',
  '/library',
  '/streak',
  '/history',
  '/notifications',
  '/together',
  '/profile'
] as const;

export const SESSION_COOKIE_NAME = process.env.SESSION_COOKIE_NAME || 'tk_session';

const INTERNAL_ORIGIN = 'https://thirukkural.invalid';
const AUTH_PAGE_SEGMENTS = new Set(['login', 'register']);
const UNSAFE_CHARS = /[\\\u0000-\u001f\u007f]/;

export function isPrivateAppPath(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return PRIVATE_APP_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function isUnsafeRedirectTarget(value: string): boolean {
  if (!value.startsWith('/') || value.startsWith('//')) return true;
  if (UNSAFE_CHARS.test(value)) return true;

  try {
    const parsed = new URL(value, INTERNAL_ORIGIN);
    if (parsed.origin !== INTERNAL_ORIGIN) return true;
    if (parsed.pathname.startsWith('//')) return true;
    if (UNSAFE_CHARS.test(parsed.pathname)) return true;
    const firstSegment = parsed.pathname.split('/')[1]?.toLowerCase() ?? '';
    if (AUTH_PAGE_SEGMENTS.has(firstSegment)) return true;
  } catch {
    return true;
  }

  return false;
}

/** Keep a post-login return path internal to this site. */
export function safeNextPath(value: string | null | undefined): string {
  if (!value || !value.startsWith('/')) return '/';

  let candidate = value;
  if (isUnsafeRedirectTarget(candidate)) return '/';

  // Inspect repeatedly decoded forms as well: the value may have arrived via
  // URLSearchParams (already decoded once) and still contain percent escapes
  // that a router or browser could decode into a leading `//`, `\`, control
  // character, or an authentication page.
  for (let pass = 0; pass < 8; pass += 1) {
    let decoded: string;
    try {
      decoded = decodeURIComponent(candidate);
    } catch {
      break;
    }
    if (decoded === candidate) break;
    candidate = decoded;
    if (isUnsafeRedirectTarget(candidate)) return '/';
  }

  return value;
}

export function loginRedirectPath(pathname: string, search = ''): string {
  const next = safeNextPath(`${pathname}${search.startsWith('?') ? search : search ? `?${search}` : ''}`);
  return `/login?next=${encodeURIComponent(next)}`;
}
