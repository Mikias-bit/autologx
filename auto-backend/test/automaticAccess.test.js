import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAutomaticAccess } from '../src/modules/auth/automaticAccess.js';
import { beginTrial, reserveTrialMessage, trialStatus } from '../src/modules/auth/trialAccess.js';

const profile = { name: 'Owner', organization: 'Example Motors', email: 'owner@example.com', companyAddress: 'Example street 10' };
function fixture() {
  let time = new Date('2026-12-16T10:00:00Z'), queue = Promise.resolve();
  const state = { row: null, invite: null, dealer: null, user: null, emails: [], calls: [], delivery: 'sent' };
  const db = {
    $executeRaw: async () => {},
    dealerAccessRequest: {
      upsert: async ({ create }) => state.row ||= { id: 'request', status: 'pending', verificationSendCount: 0, ...create },
      findUnique: async ({ where }) => state.row && Object.entries(where).every(([key, value]) => state.row[key] === value) ? { ...state.row } : null,
      update: async ({ data }) => Object.assign(state.row, data),
      updateMany: async ({ where, data }) => {
        if (state.row.status !== where.status || state.row.verifiedAt || state.row.verificationTokenHash !== where.verificationTokenHash || state.row.verificationExpiresAt <= where.verificationExpiresAt.gt) return { count: 0 };
        Object.assign(state.row, data); return { count: 1 };
      },
    },
    user: { findUnique: async () => state.user },
    dealer: { create: async ({ data }) => state.dealer = { id: 'new-workspace', ...data } },
    aiConfig: { create: async ({ data }) => { assert.equal(data.autoReply, false); } },
    dealerOnboardingInvite: {
      findUnique: async () => state.invite,
      create: async ({ data }) => state.invite = { id: 'invite', ...data },
      update: async ({ data }) => Object.assign(state.invite, data),
    },
    $transaction(fn) { const result = queue.then(() => fn(db)); queue = result.catch(() => {}); return result; },
  };
  const env = { NETLIFY_IDENTITY_SITE_URL: 'https://autologx-app.netlify.app', ACCESS_SMTP_HOST: 'mail.example.com', ACCESS_SMTP_USER: 'info@autologx.com', ACCESS_SMTP_PASSWORD: 'test-only', ACCESS_SMTP_FROM: 'info@autologx.com', AUTOLOGX_INVITE_BRIDGE_SECRET: 'test-only-shared-secret-at-least-32-characters' };
  const service = createAutomaticAccess({ db, env, now: () => time,
    createTransport: () => ({ sendMail: async mail => { state.emails.push(mail); return { accepted: [mail.to] }; }, close() {} }),
    request: async (url, options) => { state.calls.push({ url, options }); if (state.delivery === 'timeout') throw new Error('timeout'); return { ok: state.delivery === 'sent', json: async () => state.delivery === 'sent' ? { sent: true } : { definitelyNotSent: true } }; },
  });
  return { state, service, db, env, advance: ms => { time = new Date(+time + ms); }, token: () => /trial_token=([a-f0-9]{64})/.exec(state.emails.at(-1).text)[1], verify: () => service.verify({ token: /trial_token=([a-f0-9]{64})/.exec(state.emails.at(-1).text)[1], ...profile }) };
}
test('only email confirmation creates an isolated trial, disables AI and sends password invitation', async () => {
  const f = fixture();
  assert.deepEqual(await f.service.submit(profile), { received: true, verificationRequired: true });
  assert.equal(f.state.dealer, null); assert.equal(f.state.invite, null);
  assert.notEqual(f.state.row.verificationTokenHash, f.token());
  assert.equal(f.state.emails[0].from, 'info@autologx.com');
  assert.deepEqual(await f.service.inspect(f.token()), profile);
  assert.equal(f.state.dealer, null); // inspection by mail scanners never consumes or approves
  const token = f.token();
  assert.equal((await f.verify()).outcome, 'invited');
  assert.equal(f.state.dealer.accessPlan, 'trial'); assert.equal(f.state.dealer.aiMode, 'Manual');
  assert.equal(f.state.invite.role, 'manager'); assert.equal(f.state.invite.deliveryStatus, 'sent');
  assert.equal(f.state.row.verificationTokenHash, null);
  assert.equal(f.state.calls[0].url, 'https://autologx-app.netlify.app/.netlify/functions/autologx-invite');
  assert.deepEqual(JSON.parse(f.state.calls[0].options.body), { email: profile.email });
  await assert.rejects(f.service.verify({ token, ...profile }), /invalid or expired/);
  assert.equal(f.state.calls.length, 1);
});
test('concurrent submissions and confirmations send/create only once', async () => {
  const f = fixture(); await Promise.all([f.service.submit(profile), f.service.submit(profile)]);
  assert.equal(f.state.emails.length, 1);
  const results = await Promise.allSettled([f.verify(), f.verify()]);
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1); assert.equal(f.state.calls.length, 1);
});
test('expired tokens and latest-link rotation reject approval', async () => {
  const f = fixture(); await f.service.submit(profile); const original = f.token();
  f.advance(300001); await f.service.submit(profile);
  await assert.rejects(f.service.inspect(original), /invalid or expired/);
  f.advance(3600000); await assert.rejects(f.verify(), /invalid or expired/); assert.equal(f.state.dealer, null);
});
test('database cooldown and daily allowance cap verification emails', async () => {
  const f = fixture();
  for (let i = 0; i < 7; i++) { await f.service.submit(profile); f.advance(300001); }
  assert.equal(f.state.emails.length, 5);
  f.advance(86400000); await f.service.submit(profile); assert.equal(f.state.emails.length, 6);
});
test('existing users, approvals and declined requests cannot gain a new trial or tenant', async () => {
  for (const kind of ['user', 'invite', 'declined']) {
    const f = fixture(); await f.service.submit(profile);
    if (kind === 'declined') { f.state.row.status = 'declined'; await assert.rejects(f.verify(), /operator review/); }
    else { f.state[kind] = { id: 'existing', dealerId: 'original-workspace', revokedAt: new Date() }; assert.equal((await f.verify()).outcome, 'existing'); }
    assert.equal(f.state.dealer, null); assert.equal(f.state.calls.length, 0);
  }
});
test('uncertain or rejected invitation delivery persists for review without duplicate retries', async () => {
  for (const delivery of ['timeout', 'failed']) {
    const f = fixture(); f.state.delivery = delivery;
    await f.service.submit(profile); assert.equal((await f.verify()).outcome, 'delivery-review');
    assert.equal(f.state.invite.deliveryStatus, delivery === 'timeout' ? 'uncertain' : 'failed');
    await f.service.submit(profile); assert.equal(f.state.emails.length, 1);
    await assert.rejects(f.verify()); assert.equal(f.state.calls.length, 1);
  }
});
test('profile validation rejects privilege injection and control characters', async () => {
  const f = fixture();
  await assert.rejects(f.service.submit({ ...profile, dealerId: 'victim' }));
  await assert.rejects(f.service.submit({ ...profile, companyAddress: 'a\r\nb' }));
  assert.equal(f.state.emails.length, 0);
});
test('trial clock starts once, expires at boundary and message quota is reserved atomically', async () => {
  const now = new Date();
  let dealer = { id: 'trial', accessPlan: 'trial', trialMessageLimit: 1, trialMessagesUsed: 0 };
  const db = { dealer: { findUnique: async () => ({ ...dealer }), updateMany: async ({ where, data }) => {
    if (data.trialStartedAt) { if (dealer.trialStartedAt) return { count: 0 }; Object.assign(dealer, data); return { count: 1 }; }
    if (dealer.trialMessagesUsed >= where.trialMessagesUsed.lt || dealer.trialEndsAt <= where.trialEndsAt.gt) return { count: 0 };
    dealer.trialMessagesUsed++; return { count: 1 };
  } } };
  await beginTrial(db, dealer, now); const end = dealer.trialEndsAt;
  await beginTrial(db, dealer, new Date(+now + 1000)); assert.equal(dealer.trialEndsAt, end);
  assert.equal(+end - +now, 14 * 86400000);
  const results = await Promise.allSettled([reserveTrialMessage(db, dealer.id, now), reserveTrialMessage(db, dealer.id, now)]);
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
  assert.equal(trialStatus(dealer, end).active, false);
  await assert.rejects(reserveTrialMessage(db, dealer.id, end), error => error.definitelyNotSent === true);
});
