import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorkspaceService } from '../src/modules/workspace/workspaceService.js';
import { createApp } from '../src/app.js';

const manager = { id: 'user-a', dealerId: 'dealer-a', role: 'manager' };
const guest = { id: 'contact-a', name: 'Actual customer', tags: '["+31611111111"]' };
const lead = { id: 'lead-a', guestId: guest.id, conversationId: 'conversation-a', facts: { vehicleId: 'REAL-REF' }, scoring: { score: 65, qualified: true }, handoffStatus: 'pending' };
function fixture() {
  const scope = args => assert.equal(args.where.dealerId, 'dealer-a');
  const db = {
    dealer: { findUnique: async args => { assert.equal(args.where.id, 'dealer-a'); return { id: 'dealer-a', name: 'Real dealer', email: 'real@example.com', aiMode: 'Autonomous' }; } },
    user: { findUnique: async args => { assert.equal(args.where.id, 'user-a'); assert.equal(args.select.passwordHash, undefined); return { id: 'user-a', name: 'Real manager', role: 'manager' }; },
      findMany: async args => { scope(args); assert.equal(args.select.passwordHash, undefined); return [{ id: 'user-a', name: 'Real manager' }]; } },
    guest: { findMany: async args => { scope(args); assert.deepEqual(args.where.id.in, ['contact-a']); return [guest]; } },
    conversation: {
      findMany: async args => { assert.equal(args.where.guest.dealerId, 'dealer-a'); assert.equal(args.take, 100); return [{ id: 'conversation-a', primaryChannel: 'whatsapp', guest, messages: [{ body: 'Received message' }] }]; },
      groupBy: async args => { assert.equal(args.where.guest.dealerId, 'dealer-a'); return [{ primaryChannel: 'whatsapp', _count: { _all: 7 } }, { primaryChannel: 'email', _count: { _all: 2 } }]; },
    },
    message: { groupBy: async args => { assert.equal(args.where.conversation.guest.dealerId, 'dealer-a'); return [{ channel: 'whatsapp', author: 'guest', _count: { _all: 12 } }, { channel: 'whatsapp', author: 'ai', _count: { _all: 8 } }, { channel: 'email', author: 'guest', _count: { _all: 3 } }]; } },
    salesLead: { findMany: async args => { scope(args); return [lead]; }, count: async args => { scope(args); return args.where.scoring ? 2 : args.where.appointmentStatus ? 1 : 4; } },
    aiConfig: { findUnique: async args => { scope(args); return { autoReply: true }; } },
    emailIntegration: { findUnique: async args => { scope(args); return { provider: 'google', status: 'connected', email: 'real@example.com', accessToken: 'PRIVATE-EMAIL-TOKEN', refreshToken: 'PRIVATE-REFRESH' }; } },
    whatsAppIntegration: { findMany: async args => { scope(args); return [{ id: 'wa', status: 'connected', phoneNumberId: '123', wabaId: '456', verifiedAt: new Date(), accessToken: 'PRIVATE-WA-TOKEN', displayPhoneNumber: '+15550000000' }]; } },
    dealerDmsSelection: { findUnique: async args => { scope(args); return null; } },
  };
  return { db, service: createWorkspaceService(db, {}) };
}

test('workspace uses dealer-scoped records and complete aggregate counts instead of the limited display list', async () => {
  const { service } = fixture();
  const result = await service.read(manager);
  assert.equal(result.dealer.name, 'Real dealer');
  assert.deepEqual(result.counts, { conversations: 9, leads: 4, qualifiedLeads: 2, appointmentRequests: 1, receivedMessages: 15 });
  assert.equal(result.conversations.length, 1);
  assert.equal(result.leads[0].contact.phone, '+31611111111');
  assert.equal(result.leads[0].facts.vehicleId, 'REAL-REF');
  assert.equal(result.channels[0].sentOrDrafted, 8);
  assert.equal(result.integrations.email.connected, true);
  assert.equal(result.integrations.email.canConnect.google, false);
  assert.equal(result.capabilities.inventory, false);
  assert.equal(JSON.stringify(result).includes('PRIVATE'), false);
  assert.equal(JSON.stringify(result).includes('accessToken'), false);
});

test('non-managers do not receive the workspace team directory', async () => {
  const { db, service } = fixture();
  db.user.findMany = () => { throw new Error('Must not query the team'); };
  assert.deepEqual((await service.read({ ...manager, role: 'advisor' })).team, []);
});

test('unified conversation detail checks ownership and includes email and WhatsApp messages in order', async () => {
  const { db, service } = fixture();
  db.conversation.findFirst = async args => {
    if (args.where.guest.dealerId !== 'dealer-a') return null;
    assert.equal(args.select.messages.take, 200);
    return { id: 'conversation-a', primaryChannel: 'email', guest, messages: [{ id: 'new', channel: 'email' }, { id: 'old', channel: 'whatsapp' }] };
  };
  await assert.rejects(service.conversation({ ...manager, dealerId: 'dealer-b' }, 'conversation-a'), error => error.status === 404);
  assert.deepEqual((await service.conversation(manager, 'conversation-a')).messages.map(row => row.id), ['old', 'new']);
});

test('settings reject non-managers and injected tenant fields before writing', async () => {
  const { db, service } = fixture(); let writes = 0;
  db.dealer.update = async args => { writes++; assert.equal(args.where.id, 'dealer-a'); return args.data; };
  await assert.rejects(service.settings({ ...manager, role: 'advisor' }, { name: 'Name', email: '' }), error => error.status === 403);
  await assert.rejects(service.settings(manager, { name: 'Name', email: '', dealerId: 'dealer-b' }), error => error.status === 400);
  assert.equal(writes, 0);
  assert.deepEqual(await service.settings(manager, { name: ' Saved name ', email: 'TEAM@example.com' }), { name: 'Saved name', email: 'team@example.com' });
});

test('automation updates WhatsApp and email gates together and cannot target another dealer', async () => {
  const { db, service } = fixture(); const changed = [];
  db.$transaction = work => work(db);
  db.dealer.update = async args => { changed.push(args); };
  db.aiConfig.upsert = async args => { changed.push(args); return args.update; };
  await assert.rejects(service.automation({ ...manager, role: 'advisor' }, { autoReply: false }), error => error.status === 403);
  await assert.rejects(service.automation(manager, { autoReply: false, dealerId: 'dealer-b' }), error => error.status === 400);
  assert.deepEqual(await service.automation(manager, { autoReply: false }), { autoReply: false });
  assert.equal(changed[0].where.id, 'dealer-a'); assert.equal(changed[0].data.aiMode, 'Manual');
  assert.equal(changed[1].where.dealerId, 'dealer-a'); assert.equal(changed[1].update.autoReply, false);
});

test('all workspace routes require authentication', async () => {
  const server = createApp().listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    for (const [method, path] of [['GET', '/api/workspace'], ['GET', '/api/workspace/conversations/private'], ['PUT', '/api/workspace/settings'], ['PUT', '/api/workspace/automation']]) {
      assert.equal((await fetch(base + path, { method })).status, 401);
    }
  } finally { await new Promise(resolve => server.close(resolve)); }
});
