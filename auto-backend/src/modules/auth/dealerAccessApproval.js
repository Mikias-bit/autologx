export async function approveDealerAccess(db, input) {
  const email = String(input.email || '').trim().toLowerCase();
  const name = String(input.name || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || !name || name.length > 120 || typeof input.approvedBy !== 'string' || !input.approvedBy.trim()) throw new Error('Supply email, name and approvedBy.');
  const expiresAt = input.expiresAt ? new Date(input.expiresAt) : new Date(Date.now() + 14 * 86400000);
  if (!(expiresAt > new Date())) throw new Error('expiresAt must be a future date.');
  return db.$transaction(async tx => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`identity:${email}`}))`;
    if (await tx.dealerOnboardingInvite.findUnique({ where: { email } })) throw new Error('An invitation already exists; review it before reissuing.');
    let dealer;
    if (input.dealerId) {
      dealer = await tx.dealer.findUnique({ where: { id: input.dealerId } });
      if (!dealer) throw new Error('Existing dealerId not found.');
    } else {
      if (typeof input.dealerName !== 'string' || !input.dealerName.trim() || input.dealerName.length > 120) throw new Error('Supply dealerName or an existing dealerId.');
      dealer = await tx.dealer.create({ data: { name: input.dealerName.trim(), email, aiMode: 'Manual' } });
      await tx.aiConfig.create({ data: { dealerId: dealer.id, autoReply: false, autonomyLevel: 'Manual' } });
    }
    const user = await tx.user.findUnique({ where: { email } });
    if (user && (user.dealerId !== dealer.id || user.role !== 'manager' || user.netlifyIdentityId || input.linkExistingUser !== true)) throw new Error('Existing users require the same dealer/manager role and explicit linkExistingUser: true.');
    const invite = await tx.dealerOnboardingInvite.create({ data: { dealerId: dealer.id, email, name, role: 'manager', approvedBy: input.approvedBy.trim(), expiresAt } });
    await tx.dealerAccessRequest.updateMany({ where: { email, status: 'pending' }, data: { status: 'approved' } });
    return { dealerId: dealer.id, email, invitationId: invite.id, expiresAt };
  });
}
