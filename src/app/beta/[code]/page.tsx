import Link from 'next/link';
import { db } from '@/lib/db';
import { getUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Your AskRank beta invite', robots: { index: false } };

const ERR: Record<string, string> = {
  expired: 'This invite has expired. Reply to the email you got and we will send a new one.',
  used: 'This invite has already been used by another account.',
  invalid: 'This invite link is not valid.',
  already_paid: 'You already have a paid plan, so the trial is not needed.',
};

export default async function BetaInvitePage({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ error?: string }> }) {
  const { code } = await params;
  const { error } = await searchParams;
  const [invite, user] = await Promise.all([db.betaInvite.findUnique({ where: { code } }), getUser()]);
  const bad = !invite ? 'invalid' : invite.expiresAt < new Date() ? 'expired' : invite.uses >= invite.maxUses && invite.redeemedBy !== user?.id ? 'used' : null;
  const planName = invite?.plan === 'agency' ? 'Agency' : 'Weekly Monitor';

  return (
    <div className="max-w-xl mx-auto px-4 py-16 space-y-6">
      <div className="text-xs uppercase tracking-wider text-emerald-400 font-semibold">Private beta invite</div>
      <h1 className="text-3xl font-black text-white">{invite?.days ?? 7} days of AskRank {planName}, free</h1>
      <p className="text-slate-300 text-sm leading-relaxed">
        Every week AskRank asks ChatGPT Search, Perplexity and Gemini the questions your buyers ask, and shows whether they recommend your store, who
        they recommend instead, and which pages to fix. No card needed. When the trial ends you go back to the free plan unless you choose to subscribe.
      </p>
      <p className="text-slate-400 text-sm">In return, we&apos;d love 2 minutes of honest feedback before it ends.</p>
      {(error || bad) && <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-sm">{ERR[error || bad!] || 'Something went wrong.'}</div>}
      {!bad &&
        (user ? (
          <form action="/api/beta/redeem" method="post">
            <input type="hidden" name="code" value={code} />
            <button className="px-5 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold">Start my free {invite!.days}-day trial</button>
            <p className="text-xs text-slate-500 mt-2">Signed in as {user.email}</p>
          </form>
        ) : (
          <Link href={`/login?next=${encodeURIComponent(`/beta/${code}`)}`} className="inline-block px-5 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold">
            Sign in with your email to start
          </Link>
        ))}
    </div>
  );
}
