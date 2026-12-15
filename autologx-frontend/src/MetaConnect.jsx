import React, { useEffect, useRef, useState } from 'react';
import { apiRequest } from './api';
import { loadMetaSdk, startMetaSignup } from './metaSignup';

export default function MetaConnect({ token, onConnected }) {
  const [config, setConfig] = useState(null), [sdk, setSdk] = useState(null);
  const [error, setError] = useState(''), [busy, setBusy] = useState(false), [pin, setPin] = useState('');
  const attempt = useRef(null);
  useEffect(() => {
    let active = true;
    apiRequest('/api/whatsapp/signup-config', token).then(async config => {
      if (!active) return;
      setConfig(config);
      if (config.available) { const fb = await loadMetaSdk(config); if (active) setSdk(fb); }
    }).catch(e => { if (active) setError(e.message); });
    return () => { active = false; attempt.current?.cancel(); };
  }, [token]);
  async function connect() {
    setError(''); setBusy(true);
    const flow = startMetaSignup(sdk, config.configId); attempt.current = flow;
    try {
      const result = await flow.promise;
      await apiRequest('/api/whatsapp/embedded-signup', token, { body: { ...result, targetType: 'guest', ...(pin ? { pin } : {}) } });
      setPin(''); await onConnected();
    } catch (e) { setError(e.message); }
    finally { setBusy(false); attempt.current = null; }
  }
  return <div><p>Sign in with Meta, choose your business and WhatsApp number, then click Finish. AutoLogX verifies the connection before marking this step complete.</p>
    {error && <div className="wa-error" role="alert">{error}</div>}
    {config && !config.available && <p role="status">WhatsApp signup is not configured yet. Ask your AutoLogX administrator to enable it.</p>}
    <details><summary>Registering a new Cloud API number?</summary><label>Six-digit registration PIN<input type="password" inputMode="numeric" autoComplete="off" pattern="[0-9]{6}" maxLength={6} value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, ''))}/></label><p className="muted">Use your number’s registration PIN if Meta requires registration.</p></details>
    <button className="btn btn-primary" disabled={!sdk || busy || (pin.length > 0 && pin.length !== 6)} onClick={connect}>{busy ? 'Waiting for Meta…' : 'Connect with Meta'}</button>
    {busy && <button className="btn btn-outline" onClick={() => attempt.current?.cancel()}>Cancel</button>}
  </div>;
}
