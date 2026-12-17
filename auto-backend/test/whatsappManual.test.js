import test from 'node:test';
import assert from 'node:assert/strict';
import { createWhatsAppManualService } from '../src/modules/whatsapp/WhatsAppManualService.js';
function fixture() {
  const state = { sends: [], receipts: new Map(), messages: new Map(), conversation: { id: 'c1', guestId: 'g1', guest: { phone: '+31612345678' } }, inbound: { at: new Date().toISOString() }, integration: { status: 'connected', verifiedAt: new Date(), accessToken: 'encrypted', phoneNumberId: '1200992789760998', wabaId: '1362521259068155' }, lead: {} };
  const db = {
    conversation: { findFirst: async ({ where }) => where.id === 'c1' && where.guest.dealerId === 'd1' ? state.conversation : null, update: async ({ data }) => Object.assign(state.conversation, data) },
    salesLead: { findUnique: async () => state.lead, updateMany: async ({ data }) => Object.assign(state.lead, data) },
    whatsAppIntegration: { findFirst: async () => state.integration },
    whatsAppReceipt: { findUnique: async ({ where }) => state.receipts.get(where.id), create: async ({ data }) => state.receipts.set(data.id, { ...data }), update: async ({ where, data }) => Object.assign(state.receipts.get(where.id), data) },
    message: { findFirst: async ({ where }) => where.author ? state.inbound : [...state.messages.values()].find(m => m.id === where.id && m.conversationId === where.conversationId), create: async ({ data }) => state.messages.set(data.id, { ...data }), update: async ({ where, data }) => { const m = state.messages.get(where.id); state.messages.delete(where.id); Object.assign(m, data); state.messages.set(m.id, m); } },
  };
  db.$transaction = fn => fn(db);
  const service = createWhatsAppManualService({ db, withLock: async (key, fn) => { assert.equal(key, 'whatsapp:d1'); return fn(async () => {}); }, send: async args => { state.sends.push(args); return state.result || { success: true, messageId: 'wamid.1' }; } });
  return { state, service, user: { dealerId: 'd1', role: 'manager', name: 'Reviewer' }, input: { message: 'Hello', requestId: '00000000-0000-4000-8000-000000000001' } };
}
test('manual reply targets the scoped contact, pauses automation, persists and deduplicates', async () => {
  const { state, service, user, input } = fixture();
  await service.reply(user, 'c1', input);
  assert.equal(state.conversation.aiStatus, 'human-takeover'); assert.equal(state.lead.handoffStatus, 'claimed');
  assert.equal(state.sends[0].to, '+31612345678'); assert.equal(state.messages.get('m-wa-wamid.1').author, 'staff');
  assert.equal((await service.reply(user, 'c1', input)).duplicate, true); assert.equal(state.sends.length, 1);
});
test('unauthorized roles, other conversations and client-selected recipients cannot send', async () => {
  const { state, service, user, input } = fixture();
  await assert.rejects(service.reply({ ...user, role: 'viewer' }, 'c1', input), { status: 403 });
  await assert.rejects(service.reply(user, 'another-tenant', input), { status: 404 });
  await assert.rejects(service.reply(user, 'c1', { ...input, to: '+31699999999' }), { status: 400 });
  assert.equal(state.sends.length, 0);
});
test('expired reply window and disconnected integrations prevent sends', async () => {
  const { state, service, user, input } = fixture();
  state.inbound.at = new Date(Date.now() - 86401000).toISOString();
  await assert.rejects(service.reply(user, 'c1', input), { status: 409 });
  state.inbound.at = new Date().toISOString(); state.integration.tokenExpiresAt = new Date(0);
  await assert.rejects(service.reply(user, 'c1', input), { status: 409 }); assert.equal(state.sends.length, 0);
});
test('uncertain provider result is recorded and never automatically resent', async () => {
  const { state, service, user, input } = fixture(); state.result = { success: false, uncertain: true, error: 'Timeout' };
  await assert.rejects(service.reply(user, 'c1', input), { status: 409 });
  await assert.rejects(service.reply(user, 'c1', input), { status: 409 });
  assert.equal(state.sends.length, 1); assert.equal([...state.messages.values()][0].deliveryStatus, 'uncertain');
});
test('human takeover is reversible but opted-out contacts cannot resume automation', async () => {
  const { state, service, user } = fixture();
  await service.handling(user, 'c1', { mode: 'human' }); assert.equal(state.lead.handoffStatus, 'claimed');
  await service.handling(user, 'c1', { mode: 'automatic' }); assert.equal(state.conversation.aiStatus, 'ai-handling');
  state.lead.facts = { optedOut: true };
  await assert.rejects(service.handling(user, 'c1', { mode: 'automatic' }), { status: 409 });
});

test('phone-less manual replies use the scoped BSUID and refuse another WABA', async () => {
  const { state, service, user, input } = fixture();
  state.conversation.guest = { whatsappUserId: 'NL.customer123', whatsappWabaId: state.integration.wabaId };
  await service.reply(user, 'c1', input);
  assert.equal(state.sends[0].recipientUserId, 'NL.customer123'); assert.equal(state.sends[0].to, undefined);
  assert.equal(state.sends[0].recipientWabaId, state.integration.wabaId);
  state.integration.wabaId = '999';
  await assert.rejects(service.reply(user, 'c1', { ...input, requestId: '00000000-0000-4000-8000-000000000002' }), /unavailable/);
  assert.equal(state.sends.length, 1);
});
