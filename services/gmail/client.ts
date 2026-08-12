import { google } from 'googleapis';
import { prisma } from '@/lib/db';
import { decrypt, encrypt } from '@/lib/crypto';
import { getOAuth2Client, refreshGoogleAccessToken } from '../google/auth';

/**
 * Retrieves a fully authorized Gmail API client instance for a given user.
 * Automatically handles token expiration check and database credential updating.
 */
export async function getGmailClient(userId: string) {
  const mailbox = await prisma.mailbox.findFirst({
    where: { userId },
  });

  if (!mailbox) {
    throw new Error('No Gmail mailbox associated with this user.');
  }

  const oauth2Client = getOAuth2Client();

  const decryptedAccess = decrypt(mailbox.encryptedAccessToken);
  const decryptedRefresh = decrypt(mailbox.encryptedRefreshToken);

  oauth2Client.setCredentials({
    access_token: decryptedAccess,
    refresh_token: decryptedRefresh,
    expiry_date: mailbox.tokenExpiresAt.getTime(),
  });

  // Check if token is expired or close to expiring (within 2 minutes)
  const isExpired = mailbox.tokenExpiresAt.getTime() - Date.now() < 120 * 1000;

  if (isExpired) {
    try {
      console.log(`Access token for ${mailbox.email} is expired or expiring soon. Refreshing...`);
      const credentials = await refreshGoogleAccessToken(decryptedRefresh);
      const newAccessToken = credentials.access_token;
      const newExpiry = credentials.expiry_date;

      if (newAccessToken) {
        const encryptedAccess = encrypt(newAccessToken);
        const tokenExpiresAt = new Date(newExpiry || Date.now() + 3600 * 1000);

        await prisma.mailbox.update({
          where: { id: mailbox.id },
          data: {
            encryptedAccessToken: encryptedAccess,
            tokenExpiresAt,
          },
        });

        oauth2Client.setCredentials({
          access_token: newAccessToken,
          refresh_token: decryptedRefresh,
          expiry_date: tokenExpiresAt.getTime(),
        });
      }
    } catch (error: any) {
      console.error('Failed to refresh Google access token:', error);
      throw new Error('Google session expired. Please log out and reconnect your Gmail.');
    }
  }

  return google.gmail({ version: 'v1', auth: oauth2Client });
}
