import { NextRequest, NextResponse } from 'next/server';
import { getTokensFromCode, getOAuth2Client } from '@/services/google/auth';
import { google } from 'googleapis';
import { prisma } from '@/lib/db';
import { encrypt } from '@/lib/crypto';
import { setSessionCookie } from '@/lib/jwt';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get('code');
  const error = searchParams.get('error');

  if (error) {
    console.error('Google OAuth callback error parameter:', error);
    return NextResponse.redirect(new URL(`/onboarding?error=${encodeURIComponent(error)}`, request.url));
  }

  if (!code) {
    return NextResponse.redirect(new URL('/onboarding?error=missing_code', request.url));
  }

  try {
    // 1. Exchange authorization code for tokens
    const tokens = await getTokensFromCode(code);
    const { access_token, refresh_token, expiry_date } = tokens;

    if (!access_token) {
      throw new Error('No access token received from Google.');
    }

    // 2. Fetch user details from Google userinfo API
    const oauth2Client = getOAuth2Client();
    oauth2Client.setCredentials(tokens);
    const oauth2 = google.oauth2({ version: 'v2', auth: oauth2Client });
    const userInfoResponse = await oauth2.userinfo.get();
    const userInfo = userInfoResponse.data;

    const email = userInfo.email;
    const name = userInfo.name || null;
    const image = userInfo.picture || null;
    const googleAccountId = userInfo.id;

    if (!email || !googleAccountId) {
      throw new Error('Failed to retrieve user email or account ID from Google.');
    }

    // 3. Upsert user in database
    const user = await prisma.user.upsert({
      where: { email },
      update: { name, image },
      create: { email, name, image },
    });

    // 4. Encrypt tokens and upsert mailbox in database
    const encryptedAccess = encrypt(access_token);
    const tokenExpiresAt = new Date(expiry_date || Date.now() + 3600 * 1000);

    const existingMailbox = await prisma.mailbox.findUnique({
      where: { email },
    });

    // Refresh token is only returned when prompt=consent is active
    let encryptedRefresh = refresh_token ? encrypt(refresh_token) : null;
    if (!encryptedRefresh && existingMailbox) {
      encryptedRefresh = existingMailbox.encryptedRefreshToken;
    }

    if (!encryptedRefresh) {
      throw new Error('Google did not return a refresh token. Please remove our app permission from your Google Account settings and log in again.');
    }

    await prisma.mailbox.upsert({
      where: { email },
      update: {
        encryptedAccessToken: encryptedAccess,
        encryptedRefreshToken: encryptedRefresh,
        tokenExpiresAt,
        googleAccountId,
      },
      create: {
        userId: user.id,
        email,
        googleAccountId,
        encryptedAccessToken: encryptedAccess,
        encryptedRefreshToken: encryptedRefresh,
        tokenExpiresAt,
      },
    });

    // 5. Establish session cookie
    await setSessionCookie({
      userId: user.id,
      email: user.email,
      name: user.name || undefined,
      image: user.image || undefined,
    });

    // 6. Redirect to onboarding sync phase
    return NextResponse.redirect(new URL('/onboarding?sync=true', request.url));
  } catch (error: any) {
    console.error('Error during Google OAuth callback processing:', error);
    return NextResponse.redirect(
      new URL(`/onboarding?error=${encodeURIComponent(error.message || 'callback_error')}`, request.url)
    );
  }
}
