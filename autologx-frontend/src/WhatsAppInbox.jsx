import React, { useEffect, useRef, useState } from 'react';
import { MessageSquareText, RefreshCw, LockKeyhole, Phone, PlugZap } from 'lucide-react';
import { apiRequest } from './api';
import './whatsapp.css';

const time = value => value ? new Date(value).toLocaleString() : '';

export default function WhatsAppInbox({ token, onTokenChange }) {
  const [credential, setCredential] = useState('');
  const [inbox, setInbox] = useState(null);
  const [selected, setSelected] = useState('');
  const [conversation, setConversation] = useState(null);
  const [error, setError] = useState('');
  const [detailError, setDetailError] = useState('');
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [updatedAt, setUpdatedAt] = useState('');
  const [showSetup, setShowSetup] = useState(false);
  const [setupError, setSetupError] = useState('');
  const [setupBusy, setSetupBusy] = useState(false);
  const [numberId, setNumberId] = useState('');
  const [wabaId, setWabaId] = useState('');
  const [metaToken, setMetaToken] = useState('');
  const [pin, setPin] = useState('');
  const bottom = useRef(null);

  useEffect(() => {
    if (!token) { setInbox(null); setSelected(''); setUpdatedAt(''); return; }
    const controller = new AbortController();
    let timer;
    const load = async () => {
      try {
        const data = await apiRequest('/api/whatsapp/inbox', token, { signal: controller.signal });
        if (controller.signal.aborted) return;
        setInbox(data); setError(''); setUpdatedAt(new Date().toISOString());
        setSelected(current => data.conversations.some(item => item.id === current) ? current : data.conversations[0]?.id || '');
      } catch (error) {
        if (controller.signal.aborted) return;
        setError(error.message);
        if (error.status === 401) { onTokenChange(''); return; }
      }
      if (!controller.signal.aborted) timer = setTimeout(load, 5000);
    };
    load();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [token, refresh, onTokenChange]);

  useEffect(() => {
    setConversation(null); setDetailError('');
    if (!token || !selected) return;
    const controller = new AbortController();
    let timer;
    const load = async () => {
      try {
        const data = await apiRequest(`/api/whatsapp/inbox/${encodeURIComponent(selected)}`, token, { signal: controller.signal });
        if (controller.signal.aborted) return;
        setConversation(data); setDetailError('');
      } catch (error) {
        if (controller.signal.aborted) return;
        setDetailError(error.message);
        if (error.status === 401) { onTokenChange(''); return; }
      }
      if (!controller.signal.aborted) timer = setTimeout(load, 5000);
    };
    load();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [selected, token, refresh, onTokenChange]);

  const lastMessageId = conversation?.messages.at(-1)?.id;
  useEffect(() => { bottom.current?.scrollIntoView({ block: 'nearest' }); }, [lastMessageId]);

  async function unlock(event) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const clean = credential.trim().replace(/^Bearer\s+/i, '');
      await apiRequest('/api/whatsapp/inbox', clean);
      onTokenChange(clean); setCredential('');
    } catch (error) { setError(error.message); }
    finally { setBusy(false); }
  }

  async function connect(event) {
    event.preventDefault(); setSetupBusy(true); setSetupError('');
    try {
      await apiRequest('/api/whatsapp/connect-manual', token, { body: {
        phoneNumberId: numberId.trim(), wabaId: wabaId.trim(), accessToken: metaToken.trim(),
        targetType: 'guest', ...(pin ? { pin } : {}),
      } });
      setMetaToken(''); setPin(''); setShowSetup(false); setRefresh(value => value + 1);
    } catch (error) { setSetupError(error.message); }
    finally { setSetupBusy(false); }
  }

  const connection = inbox?.connections.find(item => item.connected);
  const current = inbox?.conversations.find(item => item.id === selected);
  return <div className="wa-workspace">
    <div className="page-heading"><div><h1>WhatsApp inbox</h1><p>{inbox?.dealerName || 'Connect your workspace to view real messages.'}</p></div>
      {token && <div className="wa-actions"><button className="btn btn-outline" onClick={() => setRefresh(value => value + 1)}><RefreshCw size={16}/> Refresh</button><button className="btn btn-outline" onClick={() => { onTokenChange(''); setMetaToken(''); setShowSetup(false); }}>Lock inbox</button></div>}
    </div>
    {error && <div className="wa-error" role="alert">{error}</div>}
    {!token ? <section className="panel wa-access"><LockKeyhole size={28}/><h2>Open your live workspace</h2>
      <p>Use your AutoLogX manager access token. This is separate from your Meta access token and webhook verify token.</p>
      <form onSubmit={unlock}><label>Manager access token<input type="password" required autoComplete="off" value={credential} onChange={event => setCredential(event.target.value)} /></label>
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Connecting…' : 'Open inbox'}</button></form>
      <p className="muted">Access is held in memory until you lock the inbox, sign out, or reload this page.</p>
    </section> : <>
      <section className="panel wa-number"><div><Phone size={22}/><div><strong>{connection?.number || 'No customer number connected'}</strong>
        <p>{connection ? `Phone Number ID: ${connection.phoneNumberId}` : 'Link your Meta test number to this workspace to receive messages here.'}</p></div></div>
        <button className="btn btn-outline" onClick={() => { setShowSetup(!showSetup); setMetaToken(''); setSetupError(''); }}><PlugZap size={16}/>{connection ? 'Connection setup' : 'Connect test number'}</button>
      </section>
      {showSetup && <section className="panel wa-setup"><h2>Connect a Meta test number</h2><p>Copy these details from your Meta app’s WhatsApp API Setup page. The backend verifies and saves the connection.</p>
        {setupError && <div className="wa-error" role="alert">{setupError}</div>}
        <form onSubmit={connect}><div className="form-grid"><label>Phone Number ID<input required inputMode="numeric" pattern="[0-9]+" value={numberId} onChange={event => setNumberId(event.target.value)} /></label>
          <label>WhatsApp Business Account ID<input required inputMode="numeric" pattern="[0-9]+" value={wabaId} onChange={event => setWabaId(event.target.value)} /></label></div>
          <label>Meta access token<input type="password" required autoComplete="off" value={metaToken} onChange={event => setMetaToken(event.target.value)} /></label>
          <details><summary>Number registration, if required</summary><label>Six-digit registration PIN<input type="password" autoComplete="off" pattern="[0-9]{6}" maxLength={6} value={pin} onChange={event => setPin(event.target.value)} /></label></details>
          <button className="btn btn-primary" disabled={setupBusy}>{setupBusy ? 'Verifying connection…' : 'Verify and connect number'}</button>
        </form></section>}
      <div className="wa-sync" role="status">{updatedAt ? `Last checked ${time(updatedAt)} · Updates every 5 seconds` : 'Loading workspace…'}{error && ' · Updates interrupted'}</div>
      <div className="wa-inbox panel"><aside className="wa-thread-list" aria-label="WhatsApp conversations">
        <h2>Conversations <span>{inbox?.conversations.length || 0}</span></h2>
        {inbox?.conversations.map(item => <button key={item.id} className={selected === item.id ? 'wa-thread selected' : 'wa-thread'} onClick={() => setSelected(item.id)} aria-pressed={selected === item.id}>
          <strong>{item.name}</strong><span>{item.phone || 'WhatsApp contact'}</span><p>{item.preview}</p><small>{time(item.lastAt)}</small>
        </button>)}
        {inbox && !inbox.conversations.length && <p className="wa-empty">No messages yet. After connecting the number, send it a WhatsApp message from your test phone.</p>}
        {inbox?.conversations.length >= inbox?.limit && <p className="wa-empty">Showing the latest {inbox.limit} conversations.</p>}
      </aside><section className="wa-chat" aria-label="Selected conversation">
        {current ? <><header><div><h2>{current.name}</h2><span>{current.phone}</span></div><span className="wa-handling">{current.aiStatus === 'ai-handling' ? 'Automatic replies' : 'Human handling'}</span></header>
          {detailError && <div className="wa-error" role="alert">{detailError}</div>}
          <div className="wa-messages" role="log" aria-label="Message history" aria-live="polite">
            {!conversation && !detailError && <p className="wa-empty">Loading messages…</p>}
            {conversation?.messages.length >= conversation?.limit && <p className="wa-empty">Showing the latest {conversation.limit} messages.</p>}
            {conversation?.messages.map(message => <article key={message.id} className={`wa-message ${message.author === 'guest' ? 'inbound' : 'outbound'}`}>
              <b>{message.author === 'guest' ? current.name : message.author === 'ai' ? 'AutoLogX · Automatic reply' : message.staffName || 'Your team'}</b>
              <p>{message.body}</p><small>{time(message.at)}{message.deliveryStatus && ` · ${message.deliveryStatus === 'sent' ? 'Sent to Meta' : message.deliveryStatus}`}</small>
            </article>)}<div ref={bottom}/>
          </div><footer>Live message history. Send your test inquiry from WhatsApp to see it arrive here.</footer>
        </> : <div className="wa-placeholder"><MessageSquareText size={36}/><h2>Your WhatsApp conversations</h2><p>Select a conversation to view incoming messages and replies.</p></div>}
      </section></div>
    </>}
  </div>;
}
