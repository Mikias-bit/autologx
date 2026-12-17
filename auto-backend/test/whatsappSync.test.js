import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WhatsAppConnectionService } from '../src/modules/whatsapp/WhatsAppConnectionService.js';
import { syncSummary } from '../src/modules/whatsapp/whatsappSync.js';
import { encryptToken } from '../src/utils/tokenCrypto.js';
import { matches } from './whatsappTestStore.js';

function fixture() {
  const row = { id: 'i1', dealerId: 'd1', wabaId: '123', phoneNumberId: '456', accessToken: encryptToken('test-token'), status: 'connected', verifiedAt: new Date(), onboardingMode: 'coexistence', syncStartedAt: new Date(), contactSyncStatus: null, historySyncStatus: null };
  const calls = [];
  const db = { whatsAppIntegration: {
    findFirst: async ({ where }) => matches(row, where) ? { ...row } : null,
    updateMany: async ({ where, data }) => { if (!matches(row, where)) return { count: 0 }; Object.assign(row, data); return { count: 1 }; },
  } };
  const service = new WhatsAppConnectionService({ db, request: async (path, token, options) => { calls.push(options.body.sync_type); return { request_id: `request-${options.body.sync_type}` }; } });
  return { row, calls, db, service };
}

test('parallel sync requests are claimed once and retain both Meta request IDs', async () => {
  const f = fixture();
  await Promise.all([f.service.startSync(f.row), f.service.startSync(f.row)]);
  assert.deepEqual(f.calls.sort(), ['history', 'smb_app_state_sync']);
  assert.equal(f.row.contactSyncRequestId, 'request-smb_app_state_sync');
  assert.equal(f.row.historySyncRequestId, 'request-history');
  assert.equal(syncSummary(f.row).canResume, false);
});

test('known rejection can resume while accepted work is never sent again', async () => {
  const f = fixture(), original = f.service.request;
  f.service.request = async (path, token, options) => {
    if (options.body.sync_type === 'history') throw Object.assign(new Error('Permission rejected'), { uncertain: false });
    return original(path, token, options);
  };
  await f.service.startSync(f.row);
  assert.equal(f.row.historySyncStatus, 'failed'); assert.equal(syncSummary(f.row).canResume, true);
  f.service.request = original;
  await f.service.resumeSync('d1', 'i1');
  assert.deepEqual(f.calls, ['smb_app_state_sync', 'history']);
  assert.equal(syncSummary(f.row).error, null);
});

test('ambiguous result, interrupted claim, expired window and wrong tenant cannot be retried', async () => {
  for (const status of ['needs-review', 'requesting', 'requested', 'complete', 'not-shared']) {
    const f = fixture(); f.row.contactSyncStatus = status; f.row.historySyncStatus = status;
    await assert.rejects(f.service.resumeSync('d1', 'i1'), { status: 409 }); assert.equal(f.calls.length, 0);
  }
  const f = fixture();
  await assert.rejects(f.service.resumeSync('another-dealer', 'i1'), { status: 404 });
  f.row.syncStartedAt = new Date(Date.now() - 86400001);
  await assert.rejects(f.service.resumeSync('d1', 'i1'), { status: 409 });
  f.row.syncStartedAt = null;
  await f.service.startSync(f.row); assert.equal(f.calls.length, 0);
});

test('webhook arriving before sync HTTP response keeps completion and still stores references', async () => {
  const f = fixture();
  f.service.request = async (path, token, options) => {
    if (options.body.sync_type === 'history') { f.row.historySyncStatus = 'complete'; f.row.historySyncProgress = 100; }
    else f.row.contactSyncStatus = 'received';
    return { request_id: options.body.sync_type };
  };
  await f.service.startSync(f.row);
  assert.equal(f.row.historySyncStatus, 'complete'); assert.equal(f.row.contactSyncStatus, 'received');
  assert.equal(f.row.historySyncRequestId, 'history'); assert.equal(f.row.contactSyncRequestId, 'smb_app_state_sync');
});

test('a late response cannot update a replacement number or start its history sync', async () => {
  const f = fixture();
  const snapshot = { ...f.row };
  let requests = 0;
  f.service.request = async () => { requests++; f.row.phoneNumberId = '999'; f.row.contactSyncStatus = null; return { request_id: 'old-number-request' }; };
  await f.service.startSync(snapshot);
  assert.equal(requests, 1); assert.equal(f.row.contactSyncRequestId, undefined); assert.equal(f.row.contactSyncStatus, null);
});
