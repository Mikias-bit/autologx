import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createOnboardingService } from '../src/modules/onboarding/onboardingService.js';
import { validateDmsSelection } from '../src/modules/onboarding/dmsCatalog.js';

function fixture() {
  const dealer = { id: 'a', name: 'Dealer A', onboardingCompletedAt: null, onboardingSteps: '["email","wa-guest"]' };
  const state = { dealer, selection: null, email: null, whatsapp: [] };
  const db = {
    dealer: { findUnique: async ({ where }) => where.id === 'a' ? dealer : null,
      update: async ({ data }) => Object.assign(dealer, data) },
    dealerDmsSelection: { findUnique: async ({ where }) => where.dealerId === 'a' ? state.selection : null,
      upsert: async ({ create, update }) => state.selection = state.selection ? { ...state.selection, ...update } : create },
    emailIntegration: { findUnique: async () => state.email },
    whatsAppIntegration: { findMany: async () => state.whatsapp },
    onboardingState: { upsert: async () => ({}) },
    $transaction: async work => work(db)
  };
  return { state, service: createOnboardingService(db) };
}

test('DMS accepts custom and no-system choices but rejects forged connection flags', () => {
  assert.deepEqual(validateDmsSelection({ providerKey: 'other', otherName: '  Our DMS ' }), { providerKey: 'other', otherName: 'Our DMS' });
  assert.equal(validateDmsSelection({ providerKey: 'none' }).otherName, null);
  for (const input of [{ providerKey: 'other' }, { providerKey: 'invalid' }, { providerKey: 'autoflex', connected: true }, { providerKey: 'autoflex', dealerId: 'b' }]) {
    assert.throws(() => validateDmsSelection(input), error => error.status === 400);
  }
});
test('DMS is persisted per dealer without implying an inventory connection', async () => {
  const { service } = fixture();
  const dms = await service.saveDms('a', { providerKey: 'autoflex' });
  assert.equal(dms.selected, true);
  assert.equal(dms.inventoryConnected, false);
  assert.equal((await service.getStatus('a')).dms.providerKey, 'autoflex');
  await assert.rejects(service.saveDms('b', { providerKey: 'none' }), error => error.status === 404);
});
test('historic flags cannot satisfy onboarding and missing steps block completion', async () => {
  const { service } = fixture();
  assert.deepEqual((await service.getStatus('a')).remainingSteps, ['dms', 'email', 'whatsapp']);
  await assert.rejects(service.complete('a'), error => error.status === 409);
});
test('completion uses verified channels, redacts credentials, and reflects later disconnects', async () => {
  const { state, service } = fixture();
  await service.saveDms('a', { providerKey: 'unknown' });
  state.email = { provider: 'google', status: 'connected', email: 'sales@example.com', accessToken: 'private-access', refreshToken: 'private-refresh' };
  state.whatsapp = [{ status: 'connected', targetType: 'guest', phoneNumberId: '123', wabaId: '456', verifiedAt: new Date(), accessToken: 'private-wa' }];
  const status = await service.complete('a');
  assert.equal(status.complete, true);
  assert.equal(status.dms.identificationStatus, 'unknown');
  assert.equal(JSON.stringify(status).includes('private-'), false);
  state.email.status = 'disconnected';
  assert.equal((await service.getStatus('a')).complete, false);
  state.whatsapp[0].tokenExpiresAt = new Date(0);
  assert.equal((await service.getStatus('a')).whatsapp.connected, false);
});
