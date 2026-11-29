import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Feedback · AskRank', robots: { index: false } };

const field = 'w-full mt-1 rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white';

export default async function FeedbackPage({ searchParams }: { searchParams: Promise<{ sent?: string; error?: string }> }) {
  const user = await requireUser('/feedback');
  const { sent, error } = await searchParams;
  const already = await db.feedback.count({ where: { userId: user.id } });

  return (
    <div className="max-w-xl mx-auto px-4 py-12 space-y-6">
      <h1 className="text-2xl font-black text-white">How was AskRank?</h1>
      <p className="text-sm text-slate-400">Honest answers help most, including what didn&apos;t work. Every response is read by the founder.</p>
      {sent && <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-200 text-sm">Thank you! Your feedback was sent.</div>}
      {error && <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-sm">Please pick a rating and fill in the first two questions.</div>}
      {already > 0 && !sent && <p className="text-xs text-slate-500">You&apos;ve already sent feedback; sending again adds a new response.</p>}
      <form action="/api/feedback" method="post" className="space-y-5">
        <fieldset>
          <legend className="text-sm font-semibold text-white">1. Overall, how useful was AskRank? (1 = not at all, 5 = very)</legend>
          <div className="flex gap-2 mt-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <label key={n} className="flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-700 text-sm text-white cursor-pointer has-[:checked]:bg-emerald-500 has-[:checked]:text-slate-950">
                <input type="radio" name="rating" value={n} required className="sr-only" /> {n}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="block text-sm font-semibold text-white">
          2. What problem did it solve for you, or what did you learn?
          <textarea name="solved" required rows={3} maxLength={2000} className={field} />
        </label>
        <label className="block text-sm font-semibold text-white">
          3. What did it NOT solve? What was missing, confusing or wrong?
          <textarea name="notSolved" required rows={3} maxLength={2000} className={field} />
        </label>
        <label className="block text-sm font-semibold text-white">
          4. Would you pay for it?
          <select name="wouldPay" className={field} defaultValue="">
            <option value="" disabled>Choose…</option>
            <option value="yes_monitor">Yes, $29/month (Weekly Monitor) is fair</option>
            <option value="yes_agency">Yes, Agency ($99/month) for several stores</option>
            <option value="maybe_lower">Maybe, at a lower price</option>
            <option value="maybe_features">Maybe, if it added what I said above</option>
            <option value="no">No</option>
          </select>
        </label>
        <label className="block text-sm font-semibold text-white">
          5. Anything else? (optional)
          <textarea name="comments" rows={3} maxLength={2000} className={field} />
        </label>
        <label className="flex items-start gap-2 text-sm text-slate-300">
          <input type="checkbox" name="canQuote" className="mt-1" /> You may quote my answers on the AskRank website with my first name and store name.
        </label>
        <button className="px-5 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold">Send feedback</button>
      </form>
    </div>
  );
}
