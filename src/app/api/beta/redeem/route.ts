import { NextResponse } from 'next/server';
import { getUser } from '@/lib/auth';
import { redeemInvite } from '@/lib/beta';

export async function POST(req: Request) {
  const base = (process.env.APP_URL || new URL(req.url).origin).replace(/\/$/, '');
  const code = String((await req.formData()).get('code') || '').replace(/[^\w-]/g, '').slice(0, 40);
  const user = await getUser();
  if (!user) return NextResponse.redirect(`${base}/login?next=${encodeURIComponent(`/beta/${code}`)}`, 303);
  const r = await redeemInvite(user, code);
  if (r !== 'ok') return NextResponse.redirect(`${base}/beta/${code}?error=${r}`, 303);
  return NextResponse.redirect(`${base}/dashboard?trial=1`, 303);
}
