let sdkPromise;
export function loadMetaSdk({ appId, version }) {
  if (sdkPromise) return sdkPromise;
  sdkPromise = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Meta could not load. Check your connection and try again.')), 20000);
    const init = () => { clearTimeout(timer); window.FB.init({ appId, version, xfbml: false, autoLogAppEvents: false }); resolve(window.FB); };
    if (window.FB) return init();
    window.fbAsyncInit = init;
    const script = document.createElement('script');
    script.src = 'https://connect.facebook.net/en_US/sdk.js'; script.async = true; script.crossOrigin = 'anonymous';
    script.onerror = () => { clearTimeout(timer); script.remove(); reject(new Error('Meta could not load. Please try again.')); };
    document.head.appendChild(script);
  }).catch(error => { sdkPromise = undefined; throw error; });
  return sdkPromise;
}

// Invoke synchronously from a click once the SDK is ready, so popup blockers
// see a user gesture. Wait for BOTH callbacks, in either arrival order.
export function startMetaSignup(FB, configId, { target = window, timeoutMs = 300000 } = {}) {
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
      if (['CANCEL', 'ERROR'].includes(payload.event)) return finish(new Error('Meta setup was cancelled or could not finish. Please try again.'));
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
        if (!response.authResponse?.code) return finish(new Error('Meta authorization was not completed. Please try again.'));
        code = response.authResponse.code; complete();
      }, { config_id: configId, response_type: 'code', override_default_response_type: true, extras: { setup: {} } });
    } catch { finish(new Error('Meta setup could not open. Allow popups and try again.')); }
  });
  return { promise, cancel: () => cancel?.() };
}
