// @vitest-environment node
import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { middleware } from '../src/middleware';
import {
  isPrivateAppPath,
  loginRedirectPath,
  safeNextPath
} from '../src/lib/routes';

describe('route visibility rules', () => {
  it('treats /, /login and /register as public and every application area as private', () => {
    expect(isPrivateAppPath('/')).toBe(false);
    expect(isPrivateAppPath('/login')).toBe(false);
    expect(isPrivateAppPath('/register')).toBe(false);
    expect(isPrivateAppPath('/login/help')).toBe(false);

    for (const path of [
      '/journey',
      '/journey/1',
      '/library',
      '/library/12',
      '/streak',
      '/history',
      '/notifications',
      '/together',
      '/together/abc',
      '/profile'
    ]) {
      expect(isPrivateAppPath(path), path).toBe(true);
    }
  });

  it('only accepts internal post-login return paths', () => {
    expect(safeNextPath('/library/12?tab=commentary')).toBe('/library/12?tab=commentary');
    expect(safeNextPath('/library/12?tab=commentary&q=100%25')).toBe(
      '/library/12?tab=commentary&q=100%25'
    );
    expect(safeNextPath('/journey?chapter=1#today')).toBe('/journey?chapter=1#today');
    expect(safeNextPath('https://evil.example.com/steal')).toBe('/');
    expect(safeNextPath('http://evil.example.com')).toBe('/');
    expect(safeNextPath('javascript:alert(1)')).toBe('/');
    expect(safeNextPath('//evil.example.com')).toBe('/');
    expect(safeNextPath('///evil.example.com')).toBe('/');
    expect(safeNextPath('/\\evil.example.com')).toBe('/');
    expect(safeNextPath('\\\\evil.example.com')).toBe('/');
    expect(safeNextPath('/%5Cevil.example.com')).toBe('/');
    expect(safeNextPath('/%255Cevil.example.com')).toBe('/');
    expect(safeNextPath('/%2F%2Fevil.example.com')).toBe('/');
    expect(safeNextPath('/%252F%252Fevil.example.com')).toBe('/');
    expect(safeNextPath('/%2f/evil.example.com')).toBe('/');
    expect(safeNextPath('/%00/evil')).toBe('/');
    expect(safeNextPath('/library\nLocation: https://evil.example.com')).toBe('/');
    expect(safeNextPath('/library%0d%0aLocation:%20https://evil.example.com')).toBe('/');
    expect(safeNextPath('/library\t?tab=evil')).toBe('/');
    expect(safeNextPath('/login')).toBe('/');
    expect(safeNextPath('/login/')).toBe('/');
    expect(safeNextPath('/login?next=/library')).toBe('/');
    expect(safeNextPath('/login/help')).toBe('/');
    expect(safeNextPath('/LOGIN')).toBe('/');
    expect(safeNextPath('/%6Cogin')).toBe('/');
    expect(safeNextPath('/foo/../login')).toBe('/');
    expect(safeNextPath('/register')).toBe('/');
    expect(safeNextPath('/register?next=/library')).toBe('/');
    expect(safeNextPath('/%72egister')).toBe('/');
    expect(safeNextPath('/..//evil.example.com')).toBe('/');
    expect(safeNextPath('library/12')).toBe('/');
    expect(safeNextPath(null)).toBe('/');
    expect(safeNextPath('')).toBe('/');
  });

  it('builds a login redirect that preserves the requested path and query', () => {
    expect(loginRedirectPath('/journey', '?tab=week')).toBe(
      '/login?next=%2Fjourney%3Ftab%3Dweek'
    );
  });

  it('does not preserve an unsafe requested path in a login redirect', () => {
    expect(loginRedirectPath('/login', '?next=//evil.example.com')).toBe(
      '/login?next=%2F'
    );
  });
});

describe('Next.js middleware server-side gate', () => {
  it('redirects unauthenticated private requests to /login with a safe next parameter', () => {
    const response = middleware(new NextRequest('http://localhost:3000/journey?tab=week'));
    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe(
      'http://localhost:3000/login?next=%2Fjourney%3Ftab%3Dweek'
    );
  });

  it('allows public landing and auth pages without a session cookie', () => {
    for (const path of ['/', '/login', '/register']) {
      const response = middleware(new NextRequest(`http://localhost:3000${path}`));
      expect(response.headers.get('x-middleware-next'), path).toBe('1');
    }
  });

  it('lets requests carrying the session cookie proceed to the live client/server auth checks', () => {
    const request = new NextRequest('http://localhost:3000/library/12', {
      headers: { cookie: 'tk_session=session-token' }
    });
    const response = middleware(request);
    expect(response.headers.get('x-middleware-next')).toBe('1');
  });
});
