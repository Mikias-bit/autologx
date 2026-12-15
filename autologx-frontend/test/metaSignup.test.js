import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startMetaSignup } from '../src/metaSignup.js';
function fixture() {
  const listeners = new Set(); let callback, options;
  const target = { addEventListener: (_, fn) => listeners.add(fn), removeEventListener: (_, fn) => listeners.delete(fn) };
  const FB = { login: (fn, config) => { callback = fn; options = config; } };
  const flow = startMetaSignup(FB, '123', { target, timeoutMs: 100 });
  return { flow, listeners, options, code: () => callback({ authResponse: { code: 'authorization-code' } }),
    message: (origin = 'https://www.facebook.com', event = 'FINISH', data = { waba_id: '123', phone_number_id: '456' }) => {
      for (const listener of listeners) listener({ origin, data: JSON.stringify({ type: 'WA_EMBEDDED_SIGNUP', event, data }) });
    } };
}
test('Meta signup waits for both callbacks in either order and uses v4 options', async () => {
  for (const first of ['code', 'message']) {
    const f = fixture(); f[first](); f[first === 'code' ? 'message' : 'code']();
    assert.deepEqual(await f.flow.promise, { code: 'authorization-code', wabaId: '123', phoneNumberId: '456', onboardingMode: 'standard' });
    assert.equal(f.listeners.size, 0); assert.deepEqual(f.options.extras, { setup: {} });
  }
});
test('forged Meta origins are ignored, including facebook.com lookalikes', async () => {
  const f = fixture(); f.code(); f.message('https://evilfacebook.com'); f.message('https://facebook.com.attacker.test'); f.message('http://www.facebook.com');
  assert.equal(f.listeners.size, 1);
  f.message(); assert.equal((await f.flow.promise).phoneNumberId, '456');
});
test('cancel, incomplete assets and timeout reject without keeping a listener', async () => {
  for (const action of [f => f.message(undefined, 'CANCEL'), f => f.message(undefined, 'FINISH', { waba_id: '123' }), f => f.flow.cancel(), () => {}]) {
    const f = fixture(); action(f); await assert.rejects(f.flow.promise); assert.equal(f.listeners.size, 0);
  }
});
test('Business app completion allows the backend to resolve the unique coexistence number', async () => {
  const f = fixture(); f.message(undefined, 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING', { waba_id: '123' }); f.code();
  assert.equal((await f.flow.promise).onboardingMode, 'coexistence');
});
