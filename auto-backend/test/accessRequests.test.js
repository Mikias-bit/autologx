import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createAccessRequests, createAccessNotifications, validateAccessRequest } from '../src/modules/auth/accessRequests.js';
import { createIdentityRouter } from '../src/modules/auth/identityRoutes.js';

const input = { name: ' Dealer Manager ', organization: ' Example Automotive ', email: ' MANAGER@EXAMPLE.COM ' };
function fixture() {
  const rows = [];
  const db = { dealerAccessRequest: {
    upsert: async ({ where, create, update }) => {
      assert.deepEqual(update, {});
      let row = rows.find(row => row.email === where.email);
      if (!row) { row = { id: String(rows.length + 1), status: 'pending', notificationStatus: 'pending', ...create }; rows.push(row); }
      return row;
    },
    findUnique: async ({ where }) => rows.find(row => row.id === where.id),
    updateMany: async ({ where, data }) => {
      const row = rows.find(row => Object.entries(where).every(([key, value]) => row[key] === value));
      if (!row) return { count: 0 }; Object.assign(row, data); return { count: 1 };
    },
    update: async ({ where, data }) => Object.assign(rows.find(row => row.id === where.id), data),
  } };
  return { db, rows };
}
const env = { ACCESS_SMTP_HOST: 'smtp.example.com', ACCESS_SMTP_USER: 'sender@example.com', ACCESS_SMTP_PASSWORD: 'test-secret', ACCESS_REQUEST_NOTIFY_TO: 'reviewer@example.com' };

test('access requests normalize identity, reject invalid fields and cannot include approval claims', () => {
  assert.deepEqual(validateAccessRequest(input), { name: 'Dealer Manager', organization: 'Example Automotive', email: 'manager@example.com' });
  for (const invalid of [null, [], {}, { ...input, name: '' }, { ...input, organization: ' '.repeat(5) }, { ...input, organization: 'x'.repeat(201) },
    { ...input, email: 'not-an-email' }, { ...input, email: 'x@example.com\r\nBcc: other@example.com' }, { ...input, role: 'manager' }, { ...input, dealerId: 'other' }, { ...input, status: 'approved' }]) {
    assert.throws(() => validateAccessRequest(invalid), error => error.status === 400);
  }
});

test('requests save once, never overwrite original details, and survive unavailable notifications', async () => {
  const f = fixture();
  const service = createAccessRequests({ db: f.db, notifications: { notify: async () => { throw new Error('offline'); } } });
  assert.deepEqual(await service.submit(input), { received: true });
  assert.deepEqual(await service.submit({ ...input, name: 'Changed', organization: 'Another dealer' }), { received: true });
  assert.equal(f.rows.length, 1); assert.equal(f.rows[0].name, 'Dealer Manager'); assert.equal(f.rows[0].status, 'pending');
  // This fixture deliberately has no user, dealer or invitation write methods.
});

test('operator receives the saved request once; concurrent submissions cannot duplicate delivery', async () => {
  const f = fixture(); const sent = []; let closed = 0;
  const notifications = createAccessNotifications({ db: f.db, env, createTransport: settings => {
    assert.equal(settings.secure, true); assert.equal(settings.requireTLS, true);
    return { sendMail: async mail => { sent.push(mail); return { accepted: ['reviewer@example.com'] }; }, close: () => { closed++; } };
  } });
  const service = createAccessRequests({ db: f.db, notifications });
  await Promise.all([service.submit(input), service.submit(input)]);
  assert.equal(sent.length, 1); assert.equal(sent[0].to, env.ACCESS_REQUEST_NOTIFY_TO);
  assert.match(sent[0].text, /Organization: Example Automotive/); assert.match(sent[0].text, /Email: manager@example.com/);
  assert.equal(sent[0].html, undefined); assert.equal(f.rows[0].notificationStatus, 'sent'); assert.equal(closed, 2);
  await service.submit(input); assert.equal(sent.length, 1);
});

test('missing SMTP configuration keeps notification pending; timeouts are not retried blindly', async () => {
  const f = fixture(); let sends = 0;
  const createTransport = () => ({ sendMail: async () => { sends++; throw Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' }); }, close() {} });
  await createAccessRequests({ db: f.db, notifications: createAccessNotifications({ db: f.db, env: {}, createTransport }) }).submit(input);
  assert.equal(sends, 0); assert.equal(f.rows[0].notificationStatus, 'pending');
  const notifications = createAccessNotifications({ db: f.db, env, createTransport });
  assert.equal((await notifications.notify('1')).status, 'uncertain');
  await notifications.notify('1'); assert.equal(sends, 1);
  f.rows[0].status = 'approved'; assert.equal((await notifications.notify('1')).status, 'skipped');
});

test('public request endpoint returns no session, rejects malformed input and applies rate limits', async () => {
  const f = fixture(); const app = express(); app.use(express.json());
  app.use(createIdentityRouter({ db: f.db, accessRequests: createAccessRequests({ db: f.db, notifications: { notify: async () => ({ status: 'pending' }) } }) }));
  const server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  const url = `http://127.0.0.1:${server.address().port}/request-access`;
  const post = body => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  try {
    const response = await post(input);
    assert.equal(response.status, 202); assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await response.json(), { success: true, data: { received: true } });
    assert.equal((await post({ ...input, role: 'manager' })).status, 400);
    for (let i = 0; i < 8; i++) assert.equal((await post(input)).status, 202);
    assert.equal((await post(input)).status, 429); assert.equal(f.rows.length, 1);
  } finally { await new Promise(resolve => server.close(resolve)); }
});

test('database failure reports that the request was not saved', async () => {
  const db = { dealerAccessRequest: { upsert: async () => { throw new Error('unavailable'); } } };
  await assert.rejects(createAccessRequests({ db }).submit(input), /unavailable/);
});
