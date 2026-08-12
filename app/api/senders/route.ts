import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/jwt';
import { prisma } from '@/lib/db';
import { unsubscribeFromSender } from '@/services/unsubscribe/service';
import { trashMessagesBySender } from '@/services/gmail/trash';

/**
 * GET /api/senders
 * Returns the list of senders for the active mailbox.
 */
export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const mailbox = await prisma.mailbox.findFirst({
      where: { userId: session.userId },
    });

    if (!mailbox) {
      return NextResponse.json({ error: 'No connected mailbox found.' }, { status: 404 });
    }

    const senders = await prisma.sender.findMany({
      where: { mailboxId: mailbox.id },
      orderBy: [
        { messageCount: 'desc' },
        { lastMessageAt: 'desc' },
      ],
    });

    return NextResponse.json({ senders });
  } catch (error: any) {
    console.error('Failed to retrieve senders:', error);
    return NextResponse.json({ error: 'Failed to fetch senders.' }, { status: 500 });
  }
}

/**
 * POST /api/senders
 * Triggers actions on a sender profile ('keep', 'unsubscribe', or 'trash').
 */
export async function POST(request: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { senderId, action } = body;

    if (!senderId || !action) {
      return NextResponse.json({ error: 'Missing parameters: senderId, action.' }, { status: 400 });
    }

    // Verify ownership of the sender record
    const sender = await prisma.sender.findUnique({
      where: { id: senderId },
      include: { mailbox: true },
    });

    if (!sender) {
      return NextResponse.json({ error: 'Sender not found.' }, { status: 404 });
    }

    if (sender.mailbox.userId !== session.userId) {
      return NextResponse.json({ error: 'Forbidden access to this sender.' }, { status: 403 });
    }

    if (action === 'keep') {
      await prisma.$transaction([
        prisma.sender.update({
          where: { id: senderId },
          data: { status: 'keep' },
        }),
        prisma.cleanupAction.create({
          data: {
            userId: session.userId,
            senderId,
            action: 'keep',
            messageCount: sender.messageCount,
          },
        }),
      ]);
      return NextResponse.json({ success: true, message: 'Sender status updated to kept.' });
    }

    if (action === 'unsubscribe') {
      await unsubscribeFromSender(senderId, session.userId);
      return NextResponse.json({ success: true, message: 'Sender unsubscribed successfully.' });
    }

    if (action === 'trash') {
      const result = await trashMessagesBySender(senderId, session.userId);
      return NextResponse.json({
        success: true,
        message: `${result.count} emails moved to trash successfully.`,
        count: result.count,
      });
    }

    return NextResponse.json({ error: 'Invalid action specified.' }, { status: 400 });
  } catch (error: any) {
    console.error('Failed to execute sender action:', error);
    return NextResponse.json({ error: error.message || 'Operation failed.' }, { status: 500 });
  }
}
