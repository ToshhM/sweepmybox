import { NextResponse } from 'next/server';
import { getSession } from '@/lib/jwt';
import { prisma } from '@/lib/db';
import { syncMailbox } from '@/services/gmail/sync';

/**
 * GET /api/sync
 * Retrieves the status of the current or most recent sync job.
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

    const latestJob = await prisma.syncJob.findFirst({
      where: { mailboxId: mailbox.id },
      orderBy: { startedAt: 'desc' },
    });

    return NextResponse.json({
      mailboxEmail: mailbox.email,
      lastSyncAt: mailbox.lastSyncAt,
      latestJob,
    });
  } catch (error: any) {
    console.error('Failed to retrieve sync status:', error);
    return NextResponse.json({ error: 'Failed to fetch status.' }, { status: 500 });
  }
}

/**
 * POST /api/sync
 * Triggers a fresh background scan of the connected Gmail mailbox.
 */
export async function POST() {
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

    // Check if there's already an active sync running
    const activeJob = await prisma.syncJob.findFirst({
      where: {
        mailboxId: mailbox.id,
        status: 'syncing',
      },
    });

    if (activeJob) {
      return NextResponse.json({
        success: true,
        message: 'Sync is already in progress.',
        jobId: activeJob.id,
      });
    }

    // Fire and forget the background process
    syncMailbox(session.userId).catch((err) => {
      console.error('Error executing background sync:', err);
    });

    return NextResponse.json({
      success: true,
      message: 'Mailbox scan initiated in the background.',
    });
  } catch (error: any) {
    console.error('Failed to initiate mailbox sync:', error);
    return NextResponse.json({ error: 'Failed to initiate sync.' }, { status: 500 });
  }
}
