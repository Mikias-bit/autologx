import React, { useState } from 'react';
import { apiRequest } from './api';

export default function Integrations({ data, token, onChange, onExpired }) {
  const [showWhatsApp, setShowWhatsApp] = useState(false);
  const [phoneId, setPhoneId] = useState(''); const [wabaId, setWabaId] = useState(''); const [accessToken, setAccessToken] = useState('');
  const [provider, setProvider] = useState(data.integrations.dms.providerKey || ''); const [otherName, setOtherName] = useState(data.integrations.dms.otherName || '');
  const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const [busy, setBusy] = useState('');
  const { whatsapp, email, dms, dmsOptions } = data.integrations;
  const manager = data.user.role === 'manager';
  async function run(name, action) {
    setBusy(name); setError(''); setNotice('');
    try { await action(); onChange(); }
    catch (error) { setError(error.message); if (error.status === 401) onExpired(); }
    finally { setBusy(''); }
  }
  async function oauth(provider) {
    await run(provider, async () => {
      const result = await apiRequest(`/api/email/oauth/${provider}?redirectBack=${encodeURIComponent('/?page=Integrations')}`, token);
      const destination = new URL(result.url);
      if (destination.protocol !== 'https:' || !['accounts.google.com', 'login.microsoftonline.com'].includes(destination.hostname)) throw new Error('The email provider returned an unexpected sign-in address.');
      window.location.assign(destination.href);
    });
  }
  return <>
    {error && <div className="wa-error" role="alert">{error}</div>}{notice && <div className="notice" role="status">{notice}</div>}
    <div className="live-integration-grid">
      <section className="panel live-panel" data-integration="whatsapp"><h2>WhatsApp</h2><p>Customer messaging connection</p>
        {whatsapp.length ? whatsapp.map(row => <div className="live-connection" key={row.id}><strong>{row.number}</strong><span className={`badge badge-${row.connected ? 'success' : 'warning'}`}>{row.connected ? 'Connected' : 'Reconnect required'}</span>
          {row.tokenExpiresAt && <p>Access expires {new Date(row.tokenExpiresAt).toLocaleString()}.</p>}
          <p>Last incoming message: {row.lastInboundAt ? new Date(row.lastInboundAt).toLocaleString() : 'None received'}</p>
        </div>) : <p>No WhatsApp number connected.</p>}
        {manager && <button className="btn btn-outline" onClick={() => { setShowWhatsApp(!showWhatsApp); setAccessToken(''); }}>{showWhatsApp ? 'Cancel setup' : 'Connect or replace number'}</button>}
        {showWhatsApp && <form className="live-form" onSubmit={event => { event.preventDefault(); run('whatsapp', async () => {
          await apiRequest('/api/whatsapp/connect-manual', token, { body: { targetType: 'guest', phoneNumberId: phoneId.trim(), wabaId: wabaId.trim(), accessToken: accessToken.trim() } });
          setAccessToken(''); setShowWhatsApp(false); setNotice('WhatsApp connection verified and saved.');
        }); }}>
          <p>Use the number intended for this workspace. These details are available in Meta’s WhatsApp API Setup.</p>
          <label>Phone Number ID<input required inputMode="numeric" pattern="[0-9]+" value={phoneId} onChange={e => setPhoneId(e.target.value)}/></label>
          <label>WhatsApp Business Account ID<input required inputMode="numeric" pattern="[0-9]+" value={wabaId} onChange={e => setWabaId(e.target.value)}/></label>
          <label>Meta access token<input required type="password" autoComplete="off" value={accessToken} onChange={e => setAccessToken(e.target.value)}/></label>
          <button className="btn btn-primary" disabled={Boolean(busy)}>{busy === 'whatsapp' ? 'Verifying…' : 'Verify and connect'}</button>
        </form>}
      </section>
      <section className="panel live-panel" data-integration="email"><h2>Sales email</h2><span className={`badge badge-${email.connected ? 'success' : 'neutral'}`}>{email.connected ? 'Connected' : 'Not connected'}</span>
        <p>{email.email || 'Connect your sales mailbox to receive email conversations.'}</p>{email.provider && <p>Provider: {email.provider}</p>}
        {manager && <div className="live-actions"><button className="btn btn-outline" disabled={Boolean(busy) || !email.canConnect.google} onClick={() => oauth('google')}>Connect Google</button><button className="btn btn-outline" disabled={Boolean(busy) || !email.canConnect.microsoft} onClick={() => oauth('microsoft')}>Connect Microsoft</button></div>}
        {(!email.canConnect.google || !email.canConnect.microsoft) && <p className="muted">Unavailable sign-in options need provider setup before a mailbox can be connected.</p>}
        {email.connected && <p>Incoming emails will appear in Conversations.</p>}
      </section>
      <section className="panel live-panel" data-integration="dms"><h2>Inventory system</h2><span className="badge badge-neutral">Not connected</span><p>{dms.selected ? `Selected system: ${dms.label}` : 'No inventory system selected.'}</p>
        <p>Choosing a system records your preference. Inventory sync is not available yet.</p>
        {manager && <form className="live-form" onSubmit={event => { event.preventDefault(); run('dms', async () => {
          const option = dmsOptions.find(item => item.key === provider);
          await apiRequest('/api/onboarding/dms', token, { method: 'PUT', body: { providerKey: provider, ...(option?.requiresName ? { otherName } : {}) } });
          setNotice('Inventory system preference saved.');
        }); }}><label>Your system<select required value={provider} onChange={e => setProvider(e.target.value)}><option value="">Choose a system</option>{dmsOptions.map(option => <option key={option.key} value={option.key}>{option.label}</option>)}</select></label>
          {dmsOptions.find(option => option.key === provider)?.requiresName && <label>System name<input required maxLength={120} value={otherName} onChange={e => setOtherName(e.target.value)}/></label>}
          <button className="btn btn-outline" disabled={Boolean(busy)}>{busy === 'dms' ? 'Saving…' : 'Save preference'}</button>
        </form>}
      </section>
      <section className="panel live-panel" data-integration="calendar"><h2>Calendar</h2><span className="badge badge-neutral">Not connected</span><p>Calendar booking is not available yet. Customer visit and test-drive requests are listed under Appointments for follow-up.</p></section>
    </div>
  </>;
}
