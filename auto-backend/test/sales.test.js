import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSalesAutomation } from '../src/modules/conversations/aiService.js';

function database(dealerId = 'dealer-a') {
  let lead = null; const messages = [];
  const db = {
    dealer: { findUnique: async () => ({ id: dealerId, accessPlan: 'standard' }) },
    conversation: { findFirst: async ({ where }) => where.guest.dealerId === dealerId ? { id: 'conv', guestId: 'buyer', aiStatus: 'ai-handling' } : null },
    salesLead: { findUnique: async () => lead, upsert: async ({ create, update }) => { lead = lead ? { ...lead, ...update } : create; return lead; } },
    message: { create: async ({ data }) => { messages.push(data); return data; } },
    $transaction: async fn => fn(db)
  };
  return { db, get lead() { return lead; }, messages };
}
test('all provider automation calls update sales facts and handoff without dispatching messages', async () => {
  const state = database(); const run = createSalesAutomation({ db: state.db });
  const base = { dealerId: 'dealer-a', conversationId: 'conv', channel: 'email' };
  for (const messageText of ['vehicle: CAR-1', 'budget: 20000', 'purchase within: 20 days', 'book a test drive']) {
    await run({ ...base, messageText, database: state.db });
  }
  assert.equal(state.lead.scoring.qualified, true);
  assert.equal(state.lead.handoffStatus, 'pending');
  assert.equal(state.lead.appointmentStatus, 'requested_not_booked');
  assert.ok(state.messages.every(m => m.deliveryStatus === 'pending'));
  state.lead.handoffStatus = 'claimed';
  const manual = await run({ ...base, messageText: 'hello' });
  assert.equal(manual.requiresApproval, true);
  assert.equal(manual.replyText, '');
});
test('automation rejects another dealer conversation before changing lead state', async () => {
  const state = database();
  await assert.rejects(createSalesAutomation({ db: state.db })({ dealerId: 'dealer-b', conversationId: 'conv', channel: 'whatsapp', messageText: 'hello' }), /does not belong/);
  assert.equal(state.lead, null);
});
test('opt out persists and suppresses later automatic replies', async () => {
  const state = database(); const run = createSalesAutomation({ db: state.db });
  const base = { dealerId: 'dealer-a', conversationId: 'conv', channel: 'whatsapp' };
  await run({ ...base, messageText: 'STOP' });
  const later = await run({ ...base, messageText: 'hello' });
  assert.equal(later.replyText, '');
  assert.equal(state.lead.handoffStatus, 'closed');
});
