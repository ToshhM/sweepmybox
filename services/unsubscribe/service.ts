import { prisma } from '@/lib/db';

export async function unsubscribeFromSender(senderId: string, userId: string) {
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

  if (!sender.hasUnsubscribe || !sender.unsubscribeUrl) {
    throw new Error('This sender does not offer automated unsubscribe headers.');
  }

  const url = sender.unsubscribeUrl;
  const method = sender.unsubscribeType === 'one-click' ? 'POST' : 'GET';

  try {
    if (sender.unsubscribeType === 'one-click' || sender.unsubscribeType === 'http') {
      console.log(`Unsubscribing via HTTP ${method} from URL: ${url}`);
      
      // Perform automated unsubscribe HTTP request
      const response = await fetch(url, {
        method,
        headers: {
          'User-Agent': 'MailCleaner-Client/1.0',
        },
      });

      if (!response.ok) {
        console.warn(`Unsubscribe request returned status: ${response.status}`);
      }
    } else {
      // mailto unsubscribe links
      console.log(`Mailto unsubscribe detected: ${url}. Marked locally as unsubscribed.`);
    }

    // Update database status
    await prisma.$transaction([
      prisma.sender.update({
        where: { id: senderId },
        data: { status: 'unsubscribed' },
      }),
      prisma.subscription.create({
        data: {
          senderId,
          unsubscribeMethod: sender.unsubscribeType || 'unknown',
          unsubscribeUrl: url,
          status: 'unsubscribed',
          unsubscribedAt: new Date(),
        },
      }),
      prisma.cleanupAction.create({
        data: {
          userId,
          senderId,
          action: 'unsubscribe',
          messageCount: sender.messageCount,
        },
      }),
    ]);

    return { success: true };
  } catch (error: any) {
    console.error('Error during unsubscribe operation:', error);
    throw new Error(`Failed to execute unsubscribe: ${error.message || 'Unknown network error'}`);
  }
}
