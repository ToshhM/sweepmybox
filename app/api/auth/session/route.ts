import { NextResponse } from 'next/server';
import { getSession } from '@/lib/jwt';

export async function GET() {
  try {
    const session = await getSession();
    return NextResponse.json({ session });
  } catch (error) {
    return NextResponse.json({ session: null, error: 'Session extraction failed' }, { status: 500 });
  }
}
