import { NextResponse } from 'next/server';
import { getUser } from '@/lib/auth';
import { createInvites, isAdmin } from '@/lib/beta';

export async function POST(req: Request) {
  const base = (process.env.APP_URL || new URL(req.url).origin).replace(/\/$/, '');
  const user = await getUser();
  if (!isAdmin(user)) return NextResponse.json({ error: 'not found' }, { status: 404 });
  const f = await req.formData();
  const labels = String(f.get('labels') || '').split('\n');
  const plan = f.get('plan') === 'agency' ? 'agency' : 'monitor';
  const days = Math.min(60, Math.max(1, Number(f.get('days')) || 7));
  await createInvites(labels, { plan, days });
  return NextResponse.redirect(`${base}/admin/beta`, 303);
}
