import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createIdentityRouter } from '../src/modules/auth/identityRoutes.js';
import { verifyToken } from '../src/utils/jwt.js';
import { approveDealerAccess } from '../src/modules/auth/dealerAccessApproval.js';
import { authenticate } from '../src/middlewares/auth.js';
import { prisma } from '../src/config/database.js';
import { signToken } from '../src/utils/jwt.js';
import { createIdentityAdmission, verifyIdentitySession, identityIssuer } from '../src/modules/auth/netlifyIdentity.js';

const issuer = 'https://dealerogx.example/.netlify/identity';
test('expired trials can read their workspace but cannot mutate it or initiate OAuth', async () => {
  const originalUser = prisma.user.findUnique, originalDealer = prisma.dealer.findUnique;
  prisma.user.findUnique = async () => ({ id: 'manager', dealerId: 'trial', role: 'manager', netlifyIdentityId: 'identity' });
  prisma.dealer.findUnique = async () => ({ id: 'trial', accessPlan: 'trial', trialStartedAt: new Date(0), trialEndsAt: new Date(1), trialMessageLimit: 200, trialMessagesUsed: 0 });
  try {
    for (const [method, originalUrl, expected] of [['GET', '/api/workspace', 200], ['POST', '/api/email/send', 403], ['GET', '/api/email/oauth/google', 403]]) {
      let status = 200, passed = false;
      await authenticate({ method, originalUrl, headers: { authorization: `Bearer ${signToken({ id: 'manager', dealerId: 'trial', authProvider: 'identity' })}` } },
        { status(value) { status = value; return this; }, json() {} }, () => { passed = true; });
      assert.equal(status, expected); assert.equal(passed, expected === 200);
    }
  } finally { prisma.user.findUnique = originalUser; prisma.dealer.findUnique = originalDealer; }
});
test('migrated managers cannot reuse old access codes and deleted accounts fail closed', async () => {
  const originalUser = prisma.user.findUnique, originalDealer = prisma.dealer.findUnique;
  let user = { id: 'manager', dealerId: 'approved', role: 'manager', netlifyIdentityId: 'identity' };
  prisma.user.findUnique = async () => user;
  prisma.dealer.findUnique = async () => ({ id: 'approved' });
  const invoke = async claims => {
    let status = 200, next = false;
    const res = { status(value) { status = value; return this; }, json() {} };
    await authenticate({ headers: { authorization: `Bearer ${signToken(claims)}` } }, res, () => { next = true; });
    return { status, next };
  };
  try {
    assert.equal((await invoke({ id: 'manager', dealerId: 'approved' })).status, 401);
    assert.equal((await invoke({ id: 'manager', dealerId: 'other', authProvider: 'identity' })).status, 401);
    assert.equal((await invoke({ id: 'manager', dealerId: 'approved', authProvider: 'identity' })).next, true);
    user = null;
    assert.equal((await invoke({ id: 'manager', dealerId: 'approved', authProvider: 'identity' })).status, 401);
  } finally { prisma.user.findUnique = originalUser; prisma.dealer.findUnique = originalDealer; }
});
test('HTTP admission ignores forged dealer and role; sessions last 30 minutes and public signup is denied', async () => {
  const app = express(); app.use(express.json());
  app.use(createIdentityRouter({ admit: async token => {
    assert.equal(token, 'identity-token');
    return { user: { id: 'manager', dealerId: 'approved', role: 'manager' }, onboardingRequired: true };
  } }));
  const server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    assert.equal((await fetch(base + '/register', { method: 'POST' })).status, 403);
    const response = await fetch(base + '/identity', { method: 'POST', headers: { Authorization: 'Bearer identity-token', 'Content-Type': 'application/json' }, body: JSON.stringify({ dealerId: 'attacker', role: 'admin' }) });
    assert.equal(response.status, 200); assert.equal(response.headers.get('cache-control'), 'no-store');
    const claims = verifyToken((await response.json()).data.token);
    assert.equal(claims.dealerId, 'approved'); assert.equal(claims.authProvider, 'identity'); assert.equal(claims.exp - claims.iat, 1800);
  } finally { await new Promise(resolve => server.close(resolve)); }
});

test('approval requires explicit matching existing-account migration and never overwrites invitations', async () => {
  const f = fixture();
  let created, requestUpdate;
  f.db.dealerAccessRequest.updateMany = async args => { requestUpdate = args; return { count: 1 }; };
  f.db.dealerOnboardingInvite.create = async ({ data }) => { created = data; return { id: 'new', ...data }; };
  const input = { email: 'manager@example.com', name: 'Manager', dealerId: 'approved-dealer', approvedBy: 'operator' };
  await assert.rejects(approveDealerAccess(f.db, input), /already exists/);
  f.invitations.length = 0;
  f.users.push({ id: 'old', email: input.email, dealerId: input.dealerId, role: 'manager' });
  await assert.rejects(approveDealerAccess(f.db, input), /explicit linkExistingUser/);
  await approveDealerAccess(f.db, { ...input, linkExistingUser: true });
  assert.equal(created.dealerId, 'approved-dealer'); assert.equal(created.role, 'manager');
  assert.deepEqual(requestUpdate, { where: { email: input.email, status: 'pending' }, data: { status: 'approved' } });
  f.users[0].dealerId = 'other';
  await assert.rejects(approveDealerAccess(f.db, { ...input, linkExistingUser: true }), /same dealer/);
});
test('Identity session is checked at the configured HTTPS service, never at a token-supplied issuer', async () => {
  let captured;
  const user = await verifyIdentitySession('a-valid-looking-session-token', { siteUrl: 'https://dealerogx.example', request: async (url, options) => {
    captured = { url, options }; return { ok: true, json: async () => ({ id: 'identity', email: 'MANAGER@EXAMPLE.COM', confirmed_at: '2026-11-25', user_metadata: { dealerId: 'attacker', role: 'manager' } }) };
  } });
  assert.equal(captured.url, `${issuer}/user`); assert.equal(captured.options.redirect, 'error');
  assert.equal(captured.options.headers.Authorization, 'Bearer a-valid-looking-session-token');
  assert.deepEqual(user, { id: 'identity', email: 'manager@example.com', issuer });
  for (const url of ['', 'http://dealerogx.example', 'https://name:password@dealerogx.example', 'https://dealerogx.example/other']) assert.throws(() => identityIssuer(url));
});
test('invalid, expired, unverified, banned and unavailable Identity sessions fail closed', async () => {
  const base = { siteUrl: 'https://dealerogx.example' };
  await assert.rejects(verifyIdentitySession(undefined, base), e => e.status === 401);
  await assert.rejects(verifyIdentitySession('x'.repeat(30), { ...base, request: async () => ({ ok: false, status: 401 }) }), e => e.status === 401);
  for (const data of [{ id: 'i', email: 'x@example.com' }, { id: 'i', email: 'x@example.com', confirmed_at: '2026-11-25', banned_until: '2099-01-01' }]) {
    await assert.rejects(verifyIdentitySession('x'.repeat(30), { ...base, request: async () => ({ ok: true, json: async () => data }) }), e => e.status === 403);
  }
  await assert.rejects(verifyIdentitySession('x'.repeat(30), { ...base, request: async () => { throw new Error('offline'); } }), e => e.status === 503);
});

function fixture() {
  const users = [], invitations = [{ id: 'invite', dealerId: 'approved-dealer', email: 'manager@example.com', name: 'Dealer Manager', role: 'manager', expiresAt: new Date('2099-01-01') }];
  const identity = { id: 'identity', email: 'manager@example.com', issuer };
  let chain = Promise.resolve();
  const db = {
    dealerAccessRequest: { updateMany: async () => ({ count: 0 }) },
    $executeRaw: async () => {},
    $transaction: fn => { const next = chain.then(() => fn(db)); chain = next.catch(() => {}); return next; },
    dealer: { findUnique: async ({ where }) => where.id === 'approved-dealer' ? { id: where.id, onboardingCompletedAt: null } : null },
    user: { findUnique: async ({ where }) => users.find(u => Object.entries(where).every(([k, v]) => u[k] === v)) || null,
      create: async ({ data }) => { const user = { id: 'user', ...data }; users.push(user); return user; },
      update: async ({ where, data }) => { const user = users.find(u => u.id === where.id); Object.assign(user, data); return user; } },
    dealerOnboardingInvite: { findUnique: async ({ where }) => invitations.find(i => i.email === where.email) || null,
      updateMany: async ({ where, data }) => { const invite = invitations.find(i => i.id === where.id && !i.acceptedAt && !i.revokedAt && i.expiresAt > where.expiresAt.gt);
        if (!invite) return { count: 0 }; Object.assign(invite, data); return { count: 1 }; } },
  };
  return { users, invitations, identity, db, admit: createIdentityAdmission({ db, verify: async () => identity }) };
}
test('approved manager is attached to the exact dealer, with atomic idempotent acceptance and no password exposure', async () => {
  const f = fixture(); const results = await Promise.all([f.admit('token'), f.admit('token')]);
  assert.equal(f.users.length, 1); assert.equal(f.invitations[0].identityId, 'identity'); assert(f.invitations[0].acceptedAt);
  for (const result of results) {
    assert.equal(result.user.dealerId, 'approved-dealer'); assert.equal(result.user.role, 'manager'); assert.equal(result.onboardingRequired, true);
    assert.equal(result.user.passwordHash, undefined); assert.equal(result.user.netlifyIdentityId, undefined);
  }
  assert.equal(f.users[0].passwordHash, '');
});
test('missing, expired, revoked, consumed and wrong-role approvals never create an account', async () => {
  for (const change of [f => f.invitations.pop(), f => { f.invitations[0].expiresAt = new Date(0); }, f => { f.invitations[0].revokedAt = new Date(); },
    f => { f.invitations[0].acceptedAt = new Date(); }, f => { f.invitations[0].role = 'front-office'; }, f => { f.identity.email = 'other@example.com'; }]) {
    const f = fixture(); change(f); await assert.rejects(f.admit('token'), e => e.status === 403); assert.equal(f.users.length, 0);
  }
});
test('existing accounts require an approved same-dealer and same-role mapping; existing password is preserved', async () => {
  for (const extra of [{ dealerId: 'another-dealer' }, { role: 'front-office' }, { netlifyIdentityId: 'different-identity' }]) {
    const f = fixture(); f.users.push({ id: 'existing', email: f.identity.email, dealerId: 'approved-dealer', role: 'manager', ...extra });
    await assert.rejects(f.admit('token'), e => e.status === 403);
  }
  const f = fixture(); f.users.push({ id: 'existing', email: f.identity.email, dealerId: 'approved-dealer', role: 'manager', passwordHash: 'existing-hash' });
  assert.equal((await f.admit('token')).user.id, 'existing'); assert.equal(f.users[0].passwordHash, 'existing-hash');
  f.identity.issuer = 'https://different.example/.netlify/identity'; await assert.rejects(f.admit('token'), e => e.status === 403);
});
