import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadMetaSdk, startMetaSignup } from '../src/metaSignup.js';
function fixture(settings = {}) {
  const listeners = new Set(); let callback, options;
  const target = { addEventListener: (_, fn) => listeners.add(fn), removeEventListener: (_, fn) => listeners.delete(fn) };
  const FB = { login: (fn, config) => { callback = fn; options = config; } };
  const flow = startMetaSignup(FB, '123', { target, timeoutMs: 100, ...settings });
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
  for (const action of [f => f.message(undefined, 'CANCEL'), f => f.message(undefined, 'FINISH_ONLY_WABA', { waba_id: '123' }), f => f.message(undefined, 'FINISH', { waba_id: '123' }), f => f.flow.cancel(), () => {}]) {
    const f = fixture(); action(f); await assert.rejects(f.flow.promise); assert.equal(f.listeners.size, 0);
  }
});
test('Business app completion allows the backend to resolve the unique coexistence number', async () => {
  const f = fixture({ coexistence: true }); f.message(undefined, 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING', { waba_id: '123' }); f.code();
  assert.equal((await f.flow.promise).onboardingMode, 'coexistence');
  assert.deepEqual(f.options.extras, { setup: {}, featureType: 'whatsapp_business_app_onboarding', sessionInfoVersion: '3' });
});

test('cancellation captures the abandoned step and error events retain bounded support references', async () => {
  for (const event of ['CANCEL', 'ERROR']) {
    const f = fixture();
    f.message(undefined, event, { current_step: 'PHONE_NUMBER', error_id: '12345', session_id: 'session-123', error_message: 'untrusted provider text' });
    await assert.rejects(f.flow.promise, error => {
      assert.equal(error.signupSession.event, event);
      assert.equal(error.signupSession.currentStep, 'PHONE_NUMBER');
      assert.equal(error.signupSession.errorId, '12345');
      assert.doesNotMatch(JSON.stringify(error.signupSession), /untrusted provider text/);
      return true;
    });
    assert.equal(f.listeners.size, 0);
  }
});

test('SDK loads once for simultaneous callers, recovers after failure and initializes with public configuration', async () => {
  const previousWindow = globalThis.window, previousDocument = globalThis.document;
  const scripts = [];
  let removed = 0, initialization;
  globalThis.window = {};
  globalThis.document = { createElement: () => ({ remove() { removed++; } }), head: { appendChild(script) { scripts.push(script); } } };
  try {
    const config = { appId: '123', version: 'v25.0' };
    const failed = loadMetaSdk(config);
    assert.equal(loadMetaSdk(config), failed);
    assert.equal(scripts.length, 1);
    scripts[0].onerror();
    await assert.rejects(failed, /could not load/);
    assert.equal(removed, 1);
    const ready = loadMetaSdk(config);
    assert.equal(scripts.length, 2);
    assert.equal(scripts[1].src, 'https://connect.facebook.net/en_US/sdk.js');
    window.FB = { init(options) { initialization = options; } };
    window.fbAsyncInit();
    assert.equal(await ready, window.FB);
    assert.deepEqual(initialization, { ...config, xfbml: false, autoLogAppEvents: false });
    assert.equal(await loadMetaSdk(config), window.FB);
  } finally { globalThis.window = previousWindow; globalThis.document = previousDocument; }
});
