import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE_NAME, isPrivateAppPath, loginRedirectPath } from '@/lib/routes';

/**
 * Server-side gate for private application pages. A session cookie is required
 * before private routes render; the live session is still verified against
 * `/api/auth/me` by the client guard and every private API route.
 */
export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (!isPrivateAppPath(pathname)) {
    return NextResponse.next();
  }

  if (request.cookies.get(SESSION_COOKIE_NAME)?.value) {
    return NextResponse.next();
  }

  const url = request.nextUrl.clone();
  const destination = loginRedirectPath(pathname, search);
  const parsed = new URL(destination, request.url);
  url.pathname = parsed.pathname;
  url.search = parsed.search;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    '/journey/:path*',
    '/library/:path*',
    '/streak/:path*',
    '/history/:path*',
    '/notifications/:path*',
    '/together/:path*',
    '/profile/:path*'
  ]
};
