import { NextResponse } from 'next/server';
import { getSession } from '@/lib/jwt';
import { prisma } from '@/lib/db';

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

    // 1. Total emails analyzed
    const totalEmails = await prisma.messageIndex.count({
      where: { mailboxId: mailbox.id },
    });

    // 2. Total senders detected
    const totalSenders = await prisma.sender.count({
      where: { mailboxId: mailbox.id },
    });

    // 3. Total newsletter subscriptions detected (score > 60)
    const totalSubscriptions = await prisma.sender.count({
      where: {
        mailboxId: mailbox.id,
        newsletterScore: { gt: 60 },
      },
    });

    // 4. Potentially deletable emails (emails from active/non-kept newsletters)
    const deletableSenders = await prisma.sender.findMany({
      where: {
        mailboxId: mailbox.id,
        newsletterScore: { gt: 60 },
        status: 'active',
      },
      select: {
        messageCount: true,
      },
    });

    const totalDeletableEmails = deletableSenders.reduce((sum, s) => sum + s.messageCount, 0);

    // 5. Clean percentage (deletable / total analyzed)
    const cleanPercentage = totalEmails > 0 ? Math.round((totalDeletableEmails / totalEmails) * 100) : 0;

    return NextResponse.json({
      totalEmails,
      totalSenders,
      totalSubscriptions,
      totalDeletableEmails,
      cleanPercentage,
    });
  } catch (error: any) {
    console.error('Error fetching statistics:', error);
    return NextResponse.json({ error: 'Failed to calculate statistics.' }, { status: 500 });
  }
}
