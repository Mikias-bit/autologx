export function trialStatus(dealer, now = new Date()) {
  if (dealer?.accessPlan !== 'trial') return { plan: 'standard', active: Boolean(dealer), canSend: Boolean(dealer) };
  const active = Boolean(dealer.trialStartedAt && dealer.trialEndsAt > now);
  const remainingMessages = Math.max(0, dealer.trialMessageLimit - dealer.trialMessagesUsed);
  return { plan: 'trial', active, canSend: active && remainingMessages > 0, endsAt: dealer.trialEndsAt,
    messageLimit: dealer.trialMessageLimit, messagesUsed: dealer.trialMessagesUsed, remainingMessages };
}
export async function beginTrial(db, dealer, now = new Date()) {
  if (dealer.accessPlan !== 'trial' || dealer.trialStartedAt) return dealer;
  await db.dealer.updateMany({ where: { id: dealer.id, trialStartedAt: null, accessPlan: 'trial' },
    data: { trialStartedAt: now, trialEndsAt: new Date(+now + 14 * 86400000) } });
  return db.dealer.findUnique({ where: { id: dealer.id } });
}
export async function reserveTrialMessage(db, dealerId, now = new Date()) {
  const denied = () => Object.assign(new Error('Trial expired or message allowance reached. Contact info@autologx.com.'),
    { status: 403, definitelyNotSent: true, uncertain: false });
  const dealer = await db.dealer.findUnique({ where: { id: dealerId } });
  if (!dealer) throw denied();
  if (dealer.accessPlan !== 'trial') return;
  if (!trialStatus(dealer, now).canSend) throw denied();
  const result = await db.dealer.updateMany({ where: { id: dealerId, accessPlan: 'trial', trialEndsAt: { gt: now },
    trialMessageLimit: dealer.trialMessageLimit, trialMessagesUsed: { lt: dealer.trialMessageLimit } }, data: { trialMessagesUsed: { increment: 1 } } });
  if (result.count !== 1) throw denied();
}
