import { getGmailClient } from './client';
import { prisma } from '@/lib/db';
import { parseFromHeader, parseListUnsubscribe, calculateNewsletterScore } from './heuristics';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Syncs the user's Gmail mailbox (up to 5,000 emails).
 * Triggers progressive database writes so the onboarding UI can poll and display sync status.
 */
export async function syncMailbox(userId: string) {
  // Find user's mailbox
  const mailbox = await prisma.mailbox.findFirst({
    where: { userId },
  });

  if (!mailbox) {
    throw new Error('No mailbox found associated with this user ID.');
  }

  // Create a tracking record for this synchronization job
  const job = await prisma.syncJob.create({
    data: {
      mailboxId: mailbox.id,
      status: 'syncing',
      totalMessages: 0,
      processedMessages: 0,
    },
  });

  try {
    const gmail = await getGmailClient(userId);

    // 1. Fetch message list (up to MAX_SYNC messages)
    const messageIds: string[] = [];
    let pageToken: string | undefined = undefined;
    const MAX_SYNC = process.env.MAX_SYNC_EMAILS ? parseInt(process.env.MAX_SYNC_EMAILS, 10) : 5000;

    console.log(`Starting message ID listing for ${mailbox.email}...`);
    while (messageIds.length < MAX_SYNC) {
      const listResult: any = await gmail.users.messages.list({
        userId: 'me',
        maxResults: Math.min(1000, MAX_SYNC - messageIds.length),
        pageToken,
      });

      const messages = listResult.data.messages || [];
      const ids = messages.map((m: any) => m.id).filter(Boolean) as string[];
      messageIds.push(...ids);
      pageToken = listResult.data.nextPageToken || undefined;

      if (!pageToken || messages.length === 0) break;
    }

    // Limit to exactly max sync size in case list returned slightly more
    const totalToSync = Math.min(messageIds.length, MAX_SYNC);
    const finalMessageIds = messageIds.slice(0, totalToSync);

    // Update job with total count
    await prisma.syncJob.update({
      where: { id: job.id },
      data: { totalMessages: totalToSync },
    });

    console.log(`Found ${totalToSync} messages. Starting metadata collection...`);

    // In-memory mapping structure to aggregate messages by sender and save queries
    const senderMap = new Map<
      string,
      {
        name: string | null;
        domain: string;
        messageCount: number;
        lastMessageAt: Date;
        newsletterScore: number;
        hasUnsubscribe: boolean;
        unsubscribeType: string | null;
        unsubscribeUrl: string | null;
        messages: Array<{
          gmailMessageId: string;
          subject: string | null;
          receivedAt: Date;
          gmailLabels: string[];
        }>;
      }
    >();

    // Concurrency controlled batch processing
    const batchSize = 20;
    for (let i = 0; i < finalMessageIds.length; i += batchSize) {
      const chunk = finalMessageIds.slice(i, i + batchSize);
      
      // Parallel get requests for the current chunk
      const promises = chunk.map((id) =>
        gmail.users.messages.get({
          userId: 'me',
          id,
          format: 'metadata',
          metadataHeaders: [
            'From',
            'Subject',
            'Date',
            'List-Unsubscribe',
            'List-Unsubscribe-Post',
            'List-ID',
            'Precedence',
          ],
        }).catch((err) => {
          if (err.status === 403 || err.code === 403 || err.message?.toLowerCase().includes('quota')) {
            throw err;
          }
          console.error(`Failed to fetch metadata for message ID: ${id}`, err);
          return null;
        })
      );

      let responses: any[] = [];
      let retries = 3;
      while (retries > 0) {
        try {
          responses = await Promise.all(promises);
          break; // success
        } catch (err: any) {
          if (err.status === 403 || err.code === 403 || err.message?.toLowerCase().includes('quota')) {
            console.warn(`Quota rate limit exceeded. Pausing for 6 seconds. Retries left: ${retries - 1}`);
            await sleep(6000);
            retries--;
            if (retries === 0) throw err;
          } else {
            throw err;
          }
        }
      }

      for (const res of responses) {
        if (!res || !res.data) continue;
        const msg = res.data;
        const headersList = msg.payload?.headers || [];

        // Convert headers into a helper lookup map
        const headers: Record<string, string> = {};
        for (const h of headersList) {
          if (h.name && h.value) {
            headers[h.name.toLowerCase()] = h.value;
          }
        }

        const labelIds = msg.labelIds || [];
        // Extract internalDate (reliable epoch ms)
        const internalDate = msg.internalDate ? new Date(parseInt(msg.internalDate)) : new Date();

        const fromVal = headers['from'] || '';
        const { name, email } = parseFromHeader(fromVal);
        if (!email) continue;

        const subject = headers['subject'] || null;
        const domain = email.split('@')[1] || '';

        const unsubInfo = parseListUnsubscribe(headers['list-unsubscribe'], headers['list-unsubscribe-post']);
        const newsletterScore = calculateNewsletterScore(
          {
            from: fromVal,
            listUnsubscribe: headers['list-unsubscribe'],
            listId: headers['list-id'],
            precedence: headers['precedence'],
          },
          labelIds
        );

        const existing = senderMap.get(email);
        if (existing) {
          existing.messageCount += 1;
          if (internalDate > existing.lastMessageAt) {
            existing.lastMessageAt = internalDate;
          }
          if (!existing.name && name) {
            existing.name = name;
          }
          existing.messages.push({
            gmailMessageId: msg.id!,
            subject,
            receivedAt: internalDate,
            gmailLabels: labelIds,
          });
        } else {
          senderMap.set(email, {
            name,
            domain,
            messageCount: 1,
            lastMessageAt: internalDate,
            newsletterScore,
            hasUnsubscribe: unsubInfo.hasUnsubscribe,
            unsubscribeType: unsubInfo.unsubscribeType,
            unsubscribeUrl: unsubInfo.unsubscribeUrl,
            messages: [
              {
                gmailMessageId: msg.id!,
                subject,
                receivedAt: internalDate,
                gmailLabels: labelIds,
              },
            ],
          });
        }
      }

      // Update progress in database for the polling onboarding view
      await prisma.syncJob.update({
        where: { id: job.id },
        data: { processedMessages: Math.min(i + batchSize, totalToSync) },
      });

      // Throttling delay to stay under Google API per-minute limits (25,000 units/min)
      await sleep(250);
    }

    console.log(`Fetched metadata successfully. Syncing ${senderMap.size} unique senders to database...`);

    // Fetch existing senders for this mailbox to preserve statuses (keep, unsubscribed, etc.)
    const existingSenders = await prisma.sender.findMany({
      where: {
        mailboxId: mailbox.id,
        email: { in: Array.from(senderMap.keys()) },
      },
    });
    const existingSenderStatusMap = new Map(existingSenders.map((s) => [s.email, s.status]));

    // Transactionally sync senders and messages
    for (const [email, data] of senderMap.entries()) {
      const currentStatus = existingSenderStatusMap.get(email) || 'active';

      const sender = await prisma.sender.upsert({
        where: {
          mailboxId_email: {
            mailboxId: mailbox.id,
            email,
          },
        },
        update: {
          name: data.name || undefined,
          messageCount: data.messageCount,
          lastMessageAt: data.lastMessageAt,
          newsletterScore: data.newsletterScore,
          hasUnsubscribe: data.hasUnsubscribe,
          unsubscribeType: data.unsubscribeType,
          unsubscribeUrl: data.unsubscribeUrl,
        },
        create: {
          mailboxId: mailbox.id,
          email,
          name: data.name,
          domain: data.domain,
          messageCount: data.messageCount,
          lastMessageAt: data.lastMessageAt,
          newsletterScore: data.newsletterScore,
          hasUnsubscribe: data.hasUnsubscribe,
          unsubscribeType: data.unsubscribeType,
          unsubscribeUrl: data.unsubscribeUrl,
          status: currentStatus,
        },
      });

      // Prepare individual message indexes
      const messageIndexData = data.messages.map((m) => ({
        mailboxId: mailbox.id,
        gmailMessageId: m.gmailMessageId,
        senderId: sender.id,
        subject: m.subject,
        receivedAt: m.receivedAt,
        gmailLabels: m.gmailLabels,
      }));

      // Write messages in bulk, skipping duplicates (already processed/stored)
      await prisma.messageIndex.createMany({
        data: messageIndexData,
        skipDuplicates: true,
      });
    }

    // Set SyncJob as complete
    await prisma.syncJob.update({
      where: { id: job.id },
      data: {
        status: 'completed',
        finishedAt: new Date(),
      },
    });

    // Update mailbox sync stamp
    await prisma.mailbox.update({
      where: { id: mailbox.id },
      data: { lastSyncAt: new Date() },
    });

    console.log(`Sync process finished successfully for mailbox: ${mailbox.email}`);
  } catch (error: any) {
    console.error('Sync job failure:', error);
    await prisma.syncJob.update({
      where: { id: job.id },
      data: {
        status: 'failed',
        error: error.message || 'Unknown sync failure',
        finishedAt: new Date(),
      },
    });
    throw error;
  }
}
