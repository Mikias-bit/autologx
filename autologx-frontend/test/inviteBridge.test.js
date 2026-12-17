import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createInviteHandler } from '../netlify/functions/autologx-invite.mjs';
const secret = 'a-test-secret-at-least-32-characters-long';
const env = { AUTOLOGX_INVITE_BRIDGE_SECRET: secret, URL: 'https://autologx-app.netlify.app' };
const event = { httpMethod: 'POST', headers: { authorization: `Bearer ${secret}` }, body: JSON.stringify({ email: 'owner@example.com' }) };
const context = { clientContext: { identity: { url: `${env.URL}/.netlify/identity`, token: 'runtime-operator-token' } } };
test('bridge requires shared secret and a same-site privileged runtime context', async () => {
  let calls = 0;
  const handler = createInviteHandler({ env, request: async () => { calls++; return { ok: true, json: async () => ({ id: 'new-user' }) }; } });
  assert.equal((await handler({ ...event, headers: {} }, context)).statusCode, 403);
  assert.equal((await handler(event, {})).statusCode, 503);
  assert.equal((await handler(event, { clientContext: { identity: { url: 'https://attacker.example/.netlify/identity', token: 'anything' } } })).statusCode, 503);
  assert.equal(calls, 0);
  const result = await handler(event, context); assert.equal(result.statusCode, 200); assert.equal(calls, 1);
  assert.doesNotMatch(result.body, /runtime-operator-token/);
});
test('bridge preserves uncertain delivery on timeout and classifies explicit rejection', async () => {
  const timeout = createInviteHandler({ env, request: async () => { throw new Error('timeout'); } });
  assert.equal(JSON.parse((await timeout(event, context)).body).definitelyNotSent, false);
  const rejected = createInviteHandler({ env, request: async () => ({ ok: false, status: 422 }) });
  assert.equal(JSON.parse((await rejected(event, context)).body).definitelyNotSent, true);
});

test('diagnostics distinguish configuration, authentication and provider failures without leaking secrets', async () => {
  const logs = [];
  const logger = { error: (...args) => logs.push(args) };
  const missing = createInviteHandler({ env: {}, logger });
  assert.equal(JSON.parse((await missing(event, context)).body).code, 'bridge_not_configured');
  const handler = createInviteHandler({ env, logger, request: async () => ({ ok: false, status: 500 }) });
  assert.equal(JSON.parse((await handler({ ...event, headers: {} }, context)).body).code, 'bridge_unauthorized');
  assert.equal(JSON.parse((await handler(event, {})).body).code, 'identity_not_configured');
  const result = JSON.parse((await handler(event, context)).body);
  assert.equal(result.code, 'identity_rejected');
  assert.equal(result.definitelyNotSent, false);
  assert.equal(logs.at(-1)[1].identityStatus, 500);
  assert.doesNotMatch(JSON.stringify(logs), /owner@example.com|runtime-operator-token|a-test-secret/);
});
