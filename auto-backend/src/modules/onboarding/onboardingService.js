import { verifiedConnection } from '../whatsapp/MetaClient.js';
import { describeDms, validateDmsSelection } from './dmsCatalog.js';

export function emailConnectionState(integration) {
  const provider = integration?.provider;
  const oauth = ['google', 'microsoft'].includes(provider);
  const imap = ['credentials', 'hostinger'].includes(provider);
  const connected = Boolean(integration?.status === 'connected' && integration.email &&
    (oauth ? integration.accessToken && integration.refreshToken : imap && integration.mailVerifiedAt && integration.imapPassword && integration.smtpPassword));
  return { connected, provider: provider || null, email: integration?.email || null,
    // Watch/subscription readiness is separate from account authorization. Polling
    // can operate without a live watch; cloud worker deployment is not inferred.
    pushSubscriptionActive: oauth ? Boolean(connected && integration.watchExpiresAt && integration.watchExpiresAt > new Date()) : false,
    pollingRequired: connected && (!oauth || !integration.watchExpiresAt || integration.watchExpiresAt <= new Date()),
    actions: { google: '/api/email/oauth/google', microsoft: '/api/email/oauth/microsoft',
      imap: '/api/email/test-connection', status: '/api/email/status', disconnect: '/api/email/disconnect' } };
}

export function createOnboardingService(db) {
  async function getStatus(dealerId, database = db) {
    const dealer = await database.dealer.findUnique({ where: { id: dealerId }, select: { id: true, name: true, onboardingCompletedAt: true } });
    if (!dealer) throw Object.assign(new Error('Dealer not found'), { status: 404 });
    const [selection, integration, whatsappRows] = await Promise.all([
      database.dealerDmsSelection.findUnique({ where: { dealerId } }),
      database.emailIntegration.findUnique({ where: { dealerId } }),
      database.whatsAppIntegration.findMany({ where: { dealerId, targetType: { in: ['guest', 'both'] } } })
    ]);
    const dms = describeDms(selection);
    const email = emailConnectionState(integration);
    const whatsappRow = whatsappRows.find(verifiedConnection);
    const whatsapp = { connected: Boolean(whatsappRow), phoneNumber: whatsappRow?.displayPhoneNumber || whatsappRow?.phoneNumber || null,
      onboardingMode: whatsappRow?.onboardingMode || null,
      actions: { embeddedSignup: '/api/whatsapp/embedded-signup', manual: '/api/whatsapp/connect-manual',
        status: '/api/whatsapp/status', disconnect: '/api/whatsapp/disconnect' } };
    const steps = [
      { key: 'dms', label: 'Which DMS do you use?', done: dms.selected },
      { key: 'email', label: 'Connect your sales email', done: email.connected },
      { key: 'whatsapp', label: 'Connect customer WhatsApp', done: whatsapp.connected }
    ];
    const remainingSteps = steps.filter(step => !step.done).map(step => step.key);
    return { dealerId, dealerName: dealer.name, steps, dms, email, whatsapp, remainingSteps,
      readyToComplete: remainingSteps.length === 0, completedAt: dealer.onboardingCompletedAt,
      complete: Boolean(dealer.onboardingCompletedAt && remainingSteps.length === 0) };
  }
  return {
    getStatus,
    async saveDms(dealerId, input) {
      const data = validateDmsSelection(input);
      const saved = await db.$transaction(async tx => {
        if (!await tx.dealer.findUnique({ where: { id: dealerId } })) throw Object.assign(new Error('Dealer not found'), { status: 404 });
        const selection = await tx.dealerDmsSelection.upsert({ where: { dealerId }, create: { dealerId, ...data }, update: data });
        await tx.onboardingState.upsert({ where: { dealerId }, create: { dealerId, dmsDone: true }, update: { dmsDone: true } });
        return selection;
      });
      return describeDms(saved);
    },
    async complete(dealerId) {
      return db.$transaction(async tx => {
        const status = await getStatus(dealerId, tx);
        if (!status.readyToComplete) throw Object.assign(new Error('Finish the required onboarding steps'), { status: 409, remainingSteps: status.remainingSteps });
        const dealer = await tx.dealer.update({ where: { id: dealerId }, data: { onboardingCompletedAt: status.completedAt || new Date() } });
        return { ...status, complete: true, completedAt: dealer.onboardingCompletedAt };
      });
    }
  };
}
