import 'server-only';
import { randomBytes } from 'node:crypto';
import type { User } from '@prisma/client';
import { db } from './db';
import { sendEmail, layout, button, esc } from './email';

/** Owners who may create invites and read feedback (comma-separated ADMIN_EMAILS). */
export const isAdmin = (user: Pick<User, 'email'> | null) =>
  Boolean(user) &&
  (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
    .includes(user!.email.toLowerCase());

/** On a trial: paid plan, an end date, and no subscription of their own yet. */
export const onTrial = (u: Pick<User, 'trialEndsAt' | 'billingSubscriptionId' | 'plan'>) =>
  Boolean(u.trialEndsAt && !u.billingSubscriptionId && u.plan !== 'free');

export const trialDaysLeft = (u: Pick<User, 'trialEndsAt'>) =>
  u.trialEndsAt ? Math.max(0, Math.ceil((u.trialEndsAt.getTime() - Date.now()) / 86_400_000)) : 0;

/** Ends a trial that has run out (unless they subscribed). Returns the up-to-date user. */
export async function expireTrialIfDue<T extends User>(user: T): Promise<T> {
  if (!onTrial(user) || user.trialEndsAt!.getTime() > Date.now()) return user;
  return (await db.user.update({ where: { id: user.id }, data: { plan: 'free', trialEndsAt: null } })) as T;
}

const APP_URL = () => (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
export const inviteUrl = (code: string) => `${APP_URL()}/beta/${code}`;

export async function createInvites(labels: string[], opts: { plan?: 'monitor' | 'agency'; days?: number; validForDays?: number } = {}) {
  const expiresAt = new Date(Date.now() + (opts.validForDays ?? 30) * 86_400_000);
  const out = [];
  for (const label of labels.map((l) => l.trim()).filter(Boolean).slice(0, 50)) {
    const code = randomBytes(9).toString('base64url');
    out.push(await db.betaInvite.create({ data: { code, label: label.slice(0, 200), plan: opts.plan || 'monitor', days: opts.days ?? 7, expiresAt } }));
  }
  return out;
}

export type RedeemResult = 'ok' | 'invalid' | 'expired' | 'used' | 'already_paid';

/** Gives the signed-in user the invite's plan for its number of days. One account per invite. */
export async function redeemInvite(user: User, code: string): Promise<RedeemResult> {
  const invite = await db.betaInvite.findUnique({ where: { code } });
  if (!invite) return 'invalid';
  if (invite.redeemedBy === user.id) return 'ok';
  if (invite.expiresAt < new Date()) return 'expired';
  if (user.billingSubscriptionId && user.plan !== 'free') return 'already_paid';
  // Atomic: only succeeds while uses < maxUses.
  const claimed = await db.betaInvite.updateMany({
    where: { id: invite.id, uses: { lt: invite.maxUses } },
    data: { uses: { increment: 1 }, redeemedBy: user.id, redeemedAt: new Date() },
  });
  if (claimed.count === 0) return 'used';
  await db.user.update({
    where: { id: user.id },
    data: { plan: invite.plan, trialEndsAt: new Date(Date.now() + invite.days * 86_400_000), invitedVia: invite.code, feedbackAskedAt: null },
  });
  return 'ok';
}

/** Daily: end finished trials and, two days before the end, ask once for feedback. */
export async function runTrialChores() {
  const now = new Date();
  const ended = await db.user.updateMany({
    where: { trialEndsAt: { lt: now }, billingSubscriptionId: null, NOT: { plan: 'free' } },
    data: { plan: 'free', trialEndsAt: null },
  });
  const soon = await db.user.findMany({
    where: { trialEndsAt: { gt: now, lt: new Date(now.getTime() + 2 * 86_400_000) }, billingSubscriptionId: null, feedbackAskedAt: null },
    take: 100,
  });
  let asked = 0;
  for (const u of soon) {
    const days = trialDaysLeft(u);
    try {
      await sendEmail({
        to: u.email,
        subject: `Your AskRank trial ends in ${days} day${days === 1 ? '' : 's'}: 2 minutes of feedback?`,
        html: layout(
          'How was AskRank?',
          `<p>Your free AskRank trial ends in ${days} day${days === 1 ? '' : 's'}.</p>
           <p>Would you tell us how it went? Five quick questions: a 1–5 rating, what it solved, what it didn't, and whether it's worth paying for. Every answer is read by the founder.</p>
           ${button(`${APP_URL()}/feedback`, 'Give feedback')}
           <p>Want to keep weekly monitoring? <a href="${esc(APP_URL())}/pricing">Choose a plan</a>; nothing is charged unless you do.</p>`,
        ),
        text: `Your AskRank trial ends in ${days} day(s). Feedback (2 minutes): ${APP_URL()}/feedback\nKeep monitoring: ${APP_URL()}/pricing`,
      });
      await db.user.update({ where: { id: u.id }, data: { feedbackAskedAt: now } });
      asked++;
    } catch (e) {
      console.error('feedback email failed', u.id, e);
    }
  }
  return { trialsEnded: ended.count, feedbackAsked: asked };
}
