import React, { useEffect, useRef, useState } from 'react';
import { apiRequest } from './api';
import { loadMetaSdk, startMetaSignup } from './metaSignup';

export default function MetaConnect({ token, onConnected }) {
  const [config, setConfig] = useState(null), [sdk, setSdk] = useState(null);
  const [error, setError] = useState(''), [phase, setPhase] = useState('loading'), [pin, setPin] = useState('');
  const [retry, setRetry] = useState(0), [session, setSession] = useState(null);
  const [coexistence, setCoexistence] = useState(true);
  const attempt = useRef(null), mounted = useRef(false);
  useEffect(() => {
    let active = true;
    mounted.current = true;
    const controller = new AbortController();
    setConfig(null); setSdk(null); setError(''); setPhase('loading');
    apiRequest('/api/whatsapp/signup-config', token, { signal: controller.signal }).then(async next => {
      if (!active) return;
      setConfig(next);
      if (next.available) { const fb = await loadMetaSdk(next); if (active) setSdk(fb); }
      if (active) setPhase('ready');
    }).catch(e => { if (active) { setError(e.message); setPhase('load-error'); } });
    return () => { active = false; mounted.current = false; controller.abort(); attempt.current?.cancel(); attempt.current = null; };
  }, [token, retry]);
  async function connect() {
    if (!sdk || !config?.available || attempt.current) return;
    setError(''); setSession(null); setPhase('meta');
    // Keep FB.login in the click handler so the browser permits the popup.
    const flow = startMetaSignup(sdk, config.configId, { coexistence }); attempt.current = flow;
    try {
      const result = await flow.promise;
      if (!mounted.current || attempt.current !== flow) return;
      setPhase('saving');
      await apiRequest('/api/whatsapp/embedded-signup', token, { body: { ...result, targetType: 'guest', ...(pin ? { pin } : {}) } });
      if (!mounted.current || attempt.current !== flow) return;
      setPin('');
      await onConnected();
      if (mounted.current && attempt.current === flow) setPhase('connected');
    } catch (e) {
      if (mounted.current && attempt.current === flow) { setError(e.message); setSession(e.signupSession || null); setPhase('ready'); }
    } finally { if (attempt.current === flow) attempt.current = null; }
  }
  const busy = phase === 'meta' || phase === 'saving';
  const label = phase === 'loading' ? 'Preparing secure signup…' : phase === 'meta' ? 'Complete signup in Meta…' : phase === 'saving' ? 'Verifying your connection…' : phase === 'connected' ? 'WhatsApp connected' : 'Connect WhatsApp Business';
  return <div className="wa-connect-controls" aria-busy={busy || phase === 'loading'}>
    <label>How do you use this number?<select disabled={busy} value={coexistence ? 'coexistence' : 'standard'} onChange={event => { setCoexistence(event.target.value === 'coexistence'); setPin(''); }}><option value="coexistence">Keep using my WhatsApp Business phone app</option><option value="standard">Connect a Cloud API number</option></select></label>
    {coexistence && <p>Your phone app stays available. If you share your contacts and chat history, keep WhatsApp Business open while they sync.</p>}
    <p>Sign in with Meta, choose your business and WhatsApp number, then click Finish. AutoLogX verifies the connection before marking this step complete.</p>
    {error && <div className="wa-error" role="alert">{error}{session?.currentStep && <p>Last step: {session.currentStep}</p>}{session?.errorId && <p>Meta error reference: {session.errorId}</p>}</div>}
    {config && !config.available && <p role="status">WhatsApp signup is not configured yet. Ask your AutoLogX administrator to enable it.</p>}
    {phase === 'load-error' && <button type="button" className="btn btn-outline" onClick={() => setRetry(value => value + 1)}>Retry loading Meta</button>}
    {sdk && !coexistence && <details><summary>Registering a new Cloud API number?</summary><label>Six-digit registration PIN<input type="password" inputMode="numeric" autoComplete="off" pattern="[0-9]{6}" maxLength={6} disabled={busy} value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, ''))}/></label><p className="muted">Use your number’s registration PIN if Meta requires registration.</p></details>}
    <button type="button" className="btn btn-primary wa-connect-button" disabled={!sdk || busy || phase === 'connected' || (pin.length > 0 && pin.length !== 6)} onClick={connect}>{label}</button>
    {phase === 'meta' && <button type="button" className="btn btn-outline wa-connect-cancel" onClick={() => attempt.current?.cancel()}>Cancel setup</button>}
    {(busy || phase === 'connected') && <p role="status">{phase === 'saving' ? 'Meta authorization received. Checking your number and saving the connection.' : phase === 'connected' ? 'Your WhatsApp connection is verified and saved.' : 'Complete the steps in the Meta popup to continue.'}</p>}
  </div>;
}
