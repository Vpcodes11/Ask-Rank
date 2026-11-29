import { NextResponse } from 'next/server';
import { getUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { hit } from '@/lib/rate-limit';
import { sendEmail, layout, esc } from '@/lib/email';

const clip = (v: FormDataEntryValue | null) => String(v || '').trim().slice(0, 2000);

export async function POST(req: Request) {
  const base = (process.env.APP_URL || new URL(req.url).origin).replace(/\/$/, '');
  const user = await getUser();
  if (!user) return NextResponse.redirect(`${base}/login?next=/feedback`, 303);
  const f = await req.formData();
  const rating = Number(f.get('rating'));
  const solved = clip(f.get('solved'));
  const notSolved = clip(f.get('notSolved'));
  if (!(rating >= 1 && rating <= 5) || !solved || !notSolved) return NextResponse.redirect(`${base}/feedback?error=1`, 303);
  if (!(await hit(`feedback:${user.id}`, 10, 86_400))) return NextResponse.redirect(`${base}/feedback?sent=1`, 303);
  const fb = await db.feedback.create({
    data: { userId: user.id, rating: Math.round(rating), solved, notSolved, wouldPay: clip(f.get('wouldPay')) || 'unanswered', comments: clip(f.get('comments')), canQuote: f.get('canQuote') === 'on' },
  });
  // Tell the owner straight away.
  const owners = (process.env.ADMIN_EMAILS || '').split(',').map((e) => e.trim()).filter(Boolean);
  for (const to of owners) {
    await sendEmail({
      to,
      subject: `AskRank feedback: ${fb.rating}/5 from ${user.email}`,
      html: layout('New beta feedback', `<p><b>${fb.rating}/5</b> · would pay: ${esc(fb.wouldPay)}</p><p><b>Solved:</b> ${esc(fb.solved)}</p><p><b>Not solved:</b> ${esc(fb.notSolved)}</p>${fb.comments ? `<p><b>Other:</b> ${esc(fb.comments)}</p>` : ''}<p><a href="${esc(base)}/admin/beta">All feedback</a></p>`),
      text: `${fb.rating}/5 from ${user.email}\nSolved: ${fb.solved}\nNot solved: ${fb.notSolved}\nWould pay: ${fb.wouldPay}\n${fb.comments}`,
    }).catch((e) => console.error('owner feedback email failed', e));
  }
  return NextResponse.redirect(`${base}/feedback?sent=1`, 303);
}
