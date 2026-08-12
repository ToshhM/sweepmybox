import { prisma } from '@/lib/db';
import { getGmailClient } from './client';

/**
 * Moves all indexed emails for a specific sender to Gmail's Trash folder.
 * Uses Gmail's batchModify API for fast, bulk operations (up to 1,000 messages per call).
 */
export async function trashMessagesBySender(senderId: string, userId: string) {
  const sender = await prisma.sender.findUnique({
    where: { id: senderId },
    include: { mailbox: true },
  });

  if (!sender) {
    throw new Error('Sender not found.');
  }

  if (sender.mailbox.userId !== userId) {
    throw new Error('Unauthorized action.');
  }

  // 1. Retrieve all indexed message IDs for this sender
  const messages = await prisma.messageIndex.findMany({
    where: {
      senderId,
      mailboxId: sender.mailboxId,
    },
    select: {
      gmailMessageId: true,
    },
  });

  const messageIds = messages.map((m) => m.gmailMessageId);

  if (messageIds.length === 0) {
    // Already cleaned or no messages to delete
    await prisma.sender.update({
      where: { id: senderId },
      data: { status: 'cleaned', messageCount: 0 },
    });
    return { success: true, count: 0 };
  }

  // 2. Obtain authorized Gmail client
  const gmail = await getGmailClient(userId);

  // 3. Batch modify messages to move to TRASH
  // Gmail's batchModify API handles up to 1,000 IDs per request
  const CHUNK_SIZE = 1000;
  try {
    for (let i = 0; i < messageIds.length; i += CHUNK_SIZE) {
      const chunk = messageIds.slice(i, i + CHUNK_SIZE);
      
      console.log(`Trashing batch of ${chunk.length} emails for sender: ${sender.email}...`);
      await gmail.users.messages.batchModify({
        userId: 'me',
        requestBody: {
          ids: chunk,
          addLabelIds: ['TRASH'],
          removeLabelIds: ['INBOX', 'UNREAD'], // Remove main labels to move it out of view
        },
      });
    }

    // 4. Update local records in database
    await prisma.$transaction([
      // Update sender status and set count to 0
      prisma.sender.update({
        where: { id: senderId },
        data: {
          status: 'cleaned',
          messageCount: 0,
        },
      }),
      // Remove indexed messages from database to conserve space
      prisma.messageIndex.deleteMany({
        where: {
          senderId,
          mailboxId: sender.mailboxId,
        },
      }),
      // Log the cleanup action
      prisma.cleanupAction.create({
        data: {
          userId,
          senderId,
          action: 'trash',
          messageCount: messageIds.length,
        },
      }),
    ]);

    return { success: true, count: messageIds.length };
  } catch (error: any) {
    console.error('Error batch trashing emails:', error);
    throw new Error(`Failed to trash emails: ${error.message || 'Gmail API request failed'}`);
  }
}
