import { NextResponse } from 'next/server';
import { getAuthorizationUrl } from '@/services/google/auth';

export async function GET() {
  try {
    const url = getAuthorizationUrl();
    return NextResponse.redirect(url);
  } catch (error: any) {
    console.error('Error generating Google OAuth URL:', error);
    return NextResponse.json(
      { error: 'Failed to initiate authentication flow.' },
      { status: 500 }
    );
  }
}
