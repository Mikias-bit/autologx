import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createWhatsAppInbox } from '../src/modules/whatsapp/WhatsAppInboxService.js';
import { browserCors } from '../src/middlewares/browserCors.js';
import { createApp } from '../src/app.js';

test('customer inbox scopes reads to the authenticated dealer and never returns credentials', async () => {
  const db = {
    dealer: { findUnique: async ({ where }) => { assert.equal(where.id, 'dealer-a'); return { name: 'Dealer A' }; } },
    whatsAppIntegration: { findMany: async ({ where }) => {
      assert.deepEqual(where, { dealerId: 'dealer-a', targetType: { in: ['guest', 'both'] } });
      return [{ id: 'connection', status: 'connected', verifiedAt: new Date(), phoneNumberId: '123', wabaId: '456',
        displayPhoneNumber: '+31612345678', accessToken: 'DO-NOT-EXPOSE', tokenExpiresAt: null }];
    } },
    conversation: { findMany: async args => {
      assert.deepEqual(args.where, { primaryChannel: 'whatsapp', guest: { dealerId: 'dealer-a' } });
      assert.equal(args.take, 100);
      assert.equal(args.include.messages.take, 1);
      return [{ id: 'conversation-a', guest: { name: 'Customer', tags: '["WhatsApp Contact","+31611111111"]' },
        messages: [{ body: 'Actual received text' }], summary: 'Old preview' }];
    } },
  };
  const result = await createWhatsAppInbox(db).list('dealer-a');
  assert.equal(result.connections[0].connected, true);
  assert.equal(result.conversations[0].phone, '+31611111111');
  assert.equal(result.conversations[0].preview, 'Actual received text');
  assert.equal(JSON.stringify(result).includes('DO-NOT-EXPOSE'), false);
  assert.equal(JSON.stringify(result).includes('accessToken'), false);
});

test('conversation detail rejects another dealer and sorts the bounded recent history oldest first', async () => {
  const service = createWhatsAppInbox({ conversation: { findFirst: async args => {
    assert.equal(args.where.primaryChannel, 'whatsapp');
    assert.equal(args.include.messages.where.channel, 'whatsapp');
    assert.equal(args.include.messages.take, 200);
    if (args.where.guest.dealerId !== 'owner') return null;
    return { id: 'conversation', guest: { name: 'Customer', phone: '+31611111111' }, messages: [
      { id: 'new', body: 'Reply', author: 'ai', deliveryStatus: 'delivered', knowledge: 'private' },
      { id: 'old', body: 'Question', author: 'guest' },
    ] };
  } } });
  await assert.rejects(service.detail('other', 'conversation'), error => error.status === 404);
  const result = await service.detail('owner', 'conversation');
  assert.deepEqual(result.messages.map(message => message.id), ['old', 'new']);
  assert.equal(result.messages[1].deliveryStatus, 'delivered');
  assert.equal(JSON.stringify(result).includes('private'), false);
});

test('browser preflight only grants the configured origin, while webhooks work without Origin', async () => {
  const app = express();
  app.use(browserCors(['https://autologx-app.netlify.app']));
  app.get('/test', (req, res) => res.json({ ok: true }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const url = `http://127.0.0.1:${server.address().port}/test`;
  try {
    const allowed = await fetch(url, { method: 'OPTIONS', headers: { Origin: 'https://autologx-app.netlify.app', 'Access-Control-Request-Headers': 'authorization' } });
    assert.equal(allowed.status, 204);
    assert.equal(allowed.headers.get('access-control-allow-origin'), 'https://autologx-app.netlify.app');
    assert.match(allowed.headers.get('access-control-allow-headers'), /Authorization/);
    const rejected = await fetch(url, { method: 'OPTIONS', headers: { Origin: 'https://other.netlify.app' } });
    assert.equal(rejected.status, 403);
    assert.equal(rejected.headers.get('access-control-allow-origin'), null);
    assert.equal((await fetch(url)).status, 200);
  } finally { await new Promise(resolve => server.close(resolve)); }
});

test('live inbox endpoints require a valid dealer identity', async () => {
  const server = createApp().listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    for (const path of ['/api/whatsapp/inbox', '/api/whatsapp/inbox/another-dealer']) {
      assert.equal((await fetch(base + path)).status, 401);
      assert.equal((await fetch(base + path, { headers: { Authorization: 'Bearer forged' } })).status, 401);
    }
  } finally { await new Promise(resolve => server.close(resolve)); }
});
