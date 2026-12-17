let sdkPromise;
export function loadMetaSdk({ appId, version }) {
  if (sdkPromise) return sdkPromise;
  sdkPromise = new Promise((resolve, reject) => {
    let script, settled = false;
    const previousInit = window.fbAsyncInit;
    const finish = error => {
      if (settled) return;
      settled = true; clearTimeout(timer);
      if (window.fbAsyncInit === init) window.fbAsyncInit = previousInit;
      if (error) { script?.remove(); reject(error); } else resolve(window.FB);
    };
    const timer = setTimeout(() => finish(new Error('Meta could not load. Check your connection and try again.')), 20000);
    const init = () => {
      if (settled) return;
      try { window.FB.init({ appId, version, xfbml: false, autoLogAppEvents: false }); finish(); }
      catch { finish(new Error('Meta could not initialize. Please try again.')); }
    };
    if (window.FB) return init();
    window.fbAsyncInit = init;
    script = document.createElement('script');
    script.src = 'https://connect.facebook.net/en_US/sdk.js'; script.async = true; script.crossOrigin = 'anonymous';
    script.onerror = () => finish(new Error('Meta could not load. Please try again.'));
    document.head.appendChild(script);
  }).catch(error => { sdkPromise = undefined; throw error; });
  return sdkPromise;
}

// Invoke synchronously from a click once the SDK is ready, so popup blockers
// see a user gesture. Wait for BOTH callbacks, in either arrival order.
export function startMetaSignup(FB, configId, { target = window, timeoutMs = 300000, coexistence = false } = {}) {
  let cancel;
  const promise = new Promise((resolve, reject) => {
    let code, assets, settled = false;
    const finish = (error, value) => {
      if (settled) return;
      settled = true; clearTimeout(timer); target.removeEventListener('message', onMessage);
      if (error) reject(error); else resolve(value);
    };
    cancel = () => finish(new Error('WhatsApp setup cancelled.'));
    const timer = setTimeout(() => finish(new Error('Meta setup timed out. Click Finish in Meta, then try again.')), timeoutMs);
    const complete = () => { if (code && assets) finish(null, { code, ...assets }); };
    function onMessage(event) {
      if (!/^https:\/\/(?:[a-z0-9-]+\.)*facebook\.com$/.test(event.origin)) return;
      let payload;
      try { payload = typeof event.data === 'string' ? JSON.parse(event.data) : event.data; } catch { return; }
      if (payload?.type !== 'WA_EMBEDDED_SIGNUP') return;
      if (['CANCEL', 'ERROR'].includes(payload.event)) {
        const error = new Error(payload.event === 'CANCEL' ? 'WhatsApp setup was cancelled. Your existing connection has not changed.' : 'Meta could not finish WhatsApp setup. Please try again.');
        const data = payload.data || {};
        const detail = value => typeof value === 'string' && /^[a-zA-Z0-9_ .:-]{1,120}$/.test(value) ? value : undefined;
        error.signupSession = { event: payload.event, currentStep: detail(data.current_step), errorId: detail(data.error_id), sessionId: detail(data.session_id) };
        return finish(error);
      }
      if (payload.event === 'FINISH_ONLY_WABA') return finish(new Error('Meta shared your business account without a phone number. Connect a WhatsApp business number to finish setup.'));
      if (!['FINISH', 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING'].includes(payload.event)) return;
      const { waba_id, phone_number_id } = payload.data || {};
      const coexistence = payload.event === 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING';
      if (!/^\d+$/.test(waba_id || '') || (!/^\d+$/.test(phone_number_id || '') && !coexistence)) return finish(new Error('Meta did not return a WhatsApp number. Finish adding your number and try again.'));
      assets = { wabaId: waba_id, phoneNumberId: phone_number_id, onboardingMode: coexistence ? 'coexistence' : 'standard' };
      complete();
    }
    target.addEventListener('message', onMessage);
    try {
      FB.login(response => {
        if (typeof response?.authResponse?.code !== 'string' || !response.authResponse.code) return finish(new Error('Meta authorization was not completed. Click Finish in Meta to authorize your connection.'));
        code = response.authResponse.code; complete();
      }, { config_id: configId, response_type: 'code', override_default_response_type: true,
        extras: { setup: {}, ...(coexistence ? { featureType: 'whatsapp_business_app_onboarding', sessionInfoVersion: '3' } : {}) } });
    } catch { finish(new Error('Meta setup could not open. Allow popups and try again.')); }
  });
  return { promise, cancel: () => cancel?.() };
}
