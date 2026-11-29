import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { isAdmin, inviteUrl } from '@/lib/beta';
import { db } from '@/lib/db';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Beta · AskRank', robots: { index: false } };

const PAY: Record<string, string> = { yes_monitor: 'Yes, $29', yes_agency: 'Yes, Agency', maybe_lower: 'Maybe, cheaper', maybe_features: 'Maybe, with features', no: 'No', unanswered: '—' };

/** Owner only (ADMIN_EMAILS): create invite links, see who started a trial, read feedback. */
export default async function BetaAdminPage() {
  const user = await requireUser('/admin/beta');
  if (!isAdmin(user)) notFound();
  const [invites, feedback] = await Promise.all([
    db.betaInvite.findMany({ orderBy: { createdAt: 'desc' }, take: 200 }),
    db.feedback.findMany({ orderBy: { createdAt: 'desc' }, take: 200, include: { user: { select: { email: true, plan: true, billingSubscriptionId: true } } } }),
  ]);
  const redeemerIds = invites.map((i) => i.redeemedBy).filter(Boolean) as string[];
  const redeemers = await db.user.findMany({ where: { id: { in: redeemerIds } }, select: { id: true, email: true, plan: true, trialEndsAt: true, billingSubscriptionId: true, _count: { select: { stores: true } } } });
  const byId = new Map(redeemers.map((r) => [r.id, r]));
  const avg = feedback.length ? (feedback.reduce((n, f) => n + f.rating, 0) / feedback.length).toFixed(1) : '—';
  const converted = redeemers.filter((r) => r.billingSubscriptionId).length;

  return (
    <div className="max-w-6xl mx-auto px-4 py-10 space-y-10 text-sm">
      <h1 className="text-2xl font-black text-white">Beta</h1>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          ['Invites', invites.length],
          ['Trials started', redeemers.length],
          ['Subscribed', converted],
          ['Avg rating', avg],
        ].map(([k, v]) => (
          <div key={k} className="p-4 rounded-xl bg-slate-900/60 border border-slate-800">
            <div className="text-[11px] uppercase text-slate-400">{k}</div>
            <div className="text-2xl font-black text-white">{v}</div>
          </div>
        ))}
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-white">Create invite links</h2>
        <form action="/api/admin/invites" method="post" className="space-y-2">
          <textarea name="labels" rows={5} required placeholder={'One per line, e.g.\nAcme Candles (acmecandles.com)'} className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-white" />
          <div className="flex flex-wrap gap-3 items-center text-slate-300">
            <label>Plan <select name="plan" className="ml-1 rounded bg-slate-900 border border-slate-700 px-2 py-1"><option value="monitor">Weekly Monitor</option><option value="agency">Agency</option></select></label>
            <label>Trial days <input name="days" type="number" min={1} max={60} defaultValue={7} className="ml-1 w-16 rounded bg-slate-900 border border-slate-700 px-2 py-1" /></label>
            <button className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold">Create links</button>
          </div>
          <p className="text-xs text-slate-500">Each link works for one account and can be claimed within 30 days.</p>
        </form>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-white">Invites</h2>
        <div className="overflow-x-auto rounded-xl border border-slate-800">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900 text-slate-400"><tr><th className="p-2">For</th><th className="p-2">Link</th><th className="p-2">Claimed by</th><th className="p-2">Stores</th><th className="p-2">Status</th></tr></thead>
            <tbody className="divide-y divide-slate-800 text-slate-200">
              {invites.map((i) => {
                const r = i.redeemedBy ? byId.get(i.redeemedBy) : null;
                const status = !r ? (i.expiresAt < new Date() ? 'Expired' : 'Not claimed') : r.billingSubscriptionId ? `Subscribed (${r.plan})` : r.trialEndsAt ? `Trial until ${r.trialEndsAt.toISOString().slice(0, 10)}` : 'Trial ended';
                return (
                  <tr key={i.id}>
                    <td className="p-2">{i.label}</td>
                    <td className="p-2 font-mono break-all">{inviteUrl(i.code)}</td>
                    <td className="p-2">{r?.email || '—'}</td>
                    <td className="p-2">{r?._count.stores ?? '—'}</td>
                    <td className="p-2">{status}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-white">Feedback</h2>
        {!feedback.length && <p className="text-slate-500">No feedback yet.</p>}
        {feedback.map((f) => (
          <div key={f.id} className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-1 text-slate-200">
            <div className="flex flex-wrap gap-3 text-xs text-slate-400">
              <span className="text-white font-bold">{f.rating}/5</span>
              <span>{f.user.email}</span>
              <span>Would pay: {PAY[f.wouldPay] || f.wouldPay}</span>
              <span>{f.user.billingSubscriptionId ? 'Subscribed' : 'Not subscribed'}</span>
              <span>{f.canQuote ? 'OK to quote' : 'Do not quote'}</span>
              <span>{f.createdAt.toISOString().slice(0, 10)}</span>
            </div>
            <p><b>Solved:</b> {f.solved}</p>
            <p><b>Not solved:</b> {f.notSolved}</p>
            {f.comments && <p><b>Other:</b> {f.comments}</p>}
          </div>
        ))}
      </section>
    </div>
  );
}
