import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';

export async function POST(request: NextRequest) {
  const { secretKey } = await request.json();

  if (!secretKey?.startsWith('aw_sec_')) {
    return NextResponse.json({ error: 'Invalid key format' }, { status: 400 });
  }

  const cookieStore = await cookies();
  cookieStore.set('aw_secret_key', secretKey, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  });

  return NextResponse.json({ ok: true });
}
