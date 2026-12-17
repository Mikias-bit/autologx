import { test } from 'node:test';
import assert from 'node:assert/strict';
import { peerIdentity, resolvePeer } from '../src/modules/whatsapp/whatsappIdentity.js';
import { identityStore } from './whatsappTestStore.js';

test('opaque identities are case-sensitive and isolated by dealer and WABA', async () => {
  const db = { whatsAppIdentityAlias: identityStore() };
  const resolve = (dealerId, wabaId, userId, phone) => resolvePeer(db, { dealerId, wabaId }, peerIdentity({ userId, phone }));
  const a = await resolve('a', '123', 'NL.Case');
  const b = await resolve('b', '123', 'NL.Case');
  const c = await resolve('a', '456', 'NL.Case');
  const d = await resolve('a', '123', 'NL.case');
  assert.equal(new Set([a.guestId, b.guestId, c.guestId, d.guestId]).size, 4);
  const linked = await resolve('a', '123', 'NL.Case', '+31622222222');
  assert.equal(linked.guestId, a.guestId);
  assert.equal((await resolve('a', '123', undefined, '+31622222222')).guestId, a.guestId);
});
