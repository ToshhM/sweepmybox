import { NextResponse } from 'next/server';
import { clearSessionCookie } from '@/lib/jwt';

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  await clearSessionCookie();
  
  return NextResponse.redirect(new URL('/onboarding', requestUrl.origin));
}

export async function POST(request: Request) {
  const requestUrl = new URL(request.url);
  await clearSessionCookie();
  
  return NextResponse.redirect(new URL('/onboarding', requestUrl.origin));
}
