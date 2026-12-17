import React, { useEffect, useRef, useState } from 'react';
import { MessageSquareText, RefreshCw, LockKeyhole, Phone, PlugZap } from 'lucide-react';
import { apiRequest } from './api';
import './whatsapp.css';

const time = value => value ? new Date(value).toLocaleString() : '';

export default function WhatsAppInbox({ token, onTokenChange, onSetup, canManage }) {
  const [inbox, setInbox] = useState(null);
  const [selected, setSelected] = useState('');
  const [conversation, setConversation] = useState(null);
  const [error, setError] = useState('');
  const [detailError, setDetailError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [updatedAt, setUpdatedAt] = useState('');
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

  const connection = inbox?.connections.find(item => item.connected);
  const current = inbox?.conversations.find(item => item.id === selected);
  return <div className="wa-workspace">
    <div className="page-heading"><div><h1>WhatsApp inbox</h1><p>{inbox?.dealerName || 'Connect your workspace to view real messages.'}</p></div>
      {token && <div className="wa-actions"><button className="btn btn-outline" onClick={() => setRefresh(value => value + 1)}><RefreshCw size={16}/> Refresh</button></div>}
    </div>
    {error && <div className="wa-error" role="alert">{error}</div>}
    {!token ? <section className="panel wa-access"><h2>Please sign in to open your workspace.</h2></section> : <>
      <section className="panel wa-number"><div><Phone size={22}/><div><strong>{connection?.number || 'No customer number connected'}</strong>
        <p>{connection ? 'Your customer WhatsApp connection' : 'Connect your business number through Meta in dealership setup.'}</p></div></div>
        {canManage && <button className="btn btn-outline" onClick={onSetup}><PlugZap size={16}/>Connection setup</button>}
      </section>
      <div className="wa-sync" role="status">{updatedAt ? `Last checked ${time(updatedAt)} · Updates every 5 seconds` : 'Loading workspace…'}{error && ' · Updates interrupted'}</div>
      <div className="wa-inbox panel"><aside className="wa-thread-list" aria-label="WhatsApp conversations">
        <h2>Conversations <span>{inbox?.conversations.length || 0}</span></h2>
        {inbox?.conversations.map(item => <button key={item.id} className={selected === item.id ? 'wa-thread selected' : 'wa-thread'} onClick={() => setSelected(item.id)} aria-pressed={selected === item.id}>
          <strong>{item.name}</strong><span>{item.phone || (item.username ? `@${item.username}` : 'WhatsApp contact')}</span><p>{item.preview}</p><small>{time(item.lastAt)}</small>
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
