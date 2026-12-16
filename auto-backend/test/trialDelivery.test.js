import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prisma } from '../src/config/database.js';
import { gmailClient } from '../src/modules/email/gmailClient.js';
import { microsoftClient } from '../src/modules/email/microsoftClient.js';
import { smtpClient } from '../src/modules/email/smtpClient.js';
import { WhatsAppMessagingService } from '../src/modules/whatsapp/WhatsAppMessagingService.js';
import { encryptToken } from '../src/utils/tokenCrypto.js';

test('every production send entry point blocks expired trials before provider delivery', async () => {
  const originals = [prisma.dealer.findUnique, prisma.emailIntegration.findUnique, gmailClient.getValidAccessTokenForDealer, microsoftClient.getValidAccessTokenForDealer, globalThis.fetch];
  const expired = { accessPlan: 'trial', trialStartedAt: new Date(0), trialEndsAt: new Date(1), trialMessageLimit: 200, trialMessagesUsed: 0 };
  prisma.dealer.findUnique = async () => expired;
  prisma.emailIntegration.findUnique = async () => ({ provider: 'credentials', status: 'connected', mailVerifiedAt: new Date() });
  gmailClient.getValidAccessTokenForDealer = async () => ({ accessToken: 'test', email: 'sender@example.com' });
  microsoftClient.getValidAccessTokenForDealer = async () => ({ integration: { id: 'integration', dealerId: 'trial' } });
  let deliveries = 0;
  globalThis.fetch = async () => { deliveries++; throw new Error('Should never deliver'); };
  try {
    const options = { dealerId: 'trial', to: 'recipient@example.com', bodyText: 'Hello' };
    for (const send of [() => gmailClient.sendGuestGmail(options), () => microsoftClient.sendGuestMicrosoftMail(options), () => smtpClient.sendSmtpGuestMail(options)]) {
      await assert.rejects(send(), error => error.definitelyNotSent === true && /Trial expired/.test(error.message));
    }
    const integration = { status: 'connected', phoneNumberId: '123', wabaId: '456', accessToken: encryptToken('test-token'), verifiedAt: new Date(), webhookSubscribedAt: new Date() };
    const service = new WhatsAppMessagingService({ db: { dealer: prisma.dealer, whatsAppIntegration: { findFirst: async () => integration } }, request: async () => { deliveries++; } });
    const result = await service.send({ dealerId: 'trial', to: '+31612345678', text: 'Hello' });
    assert.equal(result.success, false); assert.equal(result.uncertain, false); assert.match(result.error, /Trial expired/);
    assert.equal(deliveries, 0);
  } finally {
    [prisma.dealer.findUnique, prisma.emailIntegration.findUnique, gmailClient.getValidAccessTokenForDealer, microsoftClient.getValidAccessTokenForDealer, globalThis.fetch] = originals;
  }
});
