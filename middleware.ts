import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { jwtVerify } from 'jose';

const SECRET = new TextEncoder().encode(
  process.env.AUTH_SECRET || 'fallback-secret-at-least-32-chars-long-change-in-production'
);

const SESSION_COOKIE_NAME = 'mailcleaner_session';

export async function middleware(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const path = request.nextUrl.pathname;

  const isAuthPage = path.startsWith('/onboarding');
  const isProtectedPage =
    path.startsWith('/dashboard') ||
    path.startsWith('/unsubscriber') ||
    path.startsWith('/history') ||
    path.startsWith('/admin');

  if (isProtectedPage) {
    if (!token) {
      return NextResponse.redirect(new URL('/onboarding', request.url));
    }
    try {
      await jwtVerify(token, SECRET);
      return NextResponse.next();
    } catch {
      const response = NextResponse.redirect(new URL('/onboarding?error=session_expired', request.url));
      response.cookies.delete(SESSION_COOKIE_NAME);
      return response;
    }
  }

  const isSync = request.nextUrl.searchParams.get('sync') === 'true';

  if (isAuthPage && token && !isSync) {
    try {
      await jwtVerify(token, SECRET);
      return NextResponse.redirect(new URL('/dashboard', request.url));
    } catch {
      // Session token invalid, let user access onboarding to login again
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/dashboard/:path*',
    '/unsubscriber/:path*',
    '/history/:path*',
    '/admin/:path*',
    '/onboarding',
  ],
};
