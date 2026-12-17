import React, { useEffect, useRef, useState } from 'react';
import { MessageSquareText } from 'lucide-react';
import { apiRequest } from './api';

const date = value => value ? new Date(value).toLocaleString() : '';
export default function Conversations({ token, conversations, selected, onSelect, onExpired, canReply = false, onChange }) {
  const [channel, setChannel] = useState('all');
  const [search, setSearch] = useState('');
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState('');
  const bottom = useRef(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [actionError, setActionError] = useState('');
  const [reload, setReload] = useState(0);
  const attempt = useRef(null);
  useEffect(() => { setDraft(''); setActionError(''); attempt.current = null; }, [selected]);
  const shown = conversations.filter(item => (channel === 'all' || item.channel === channel) && `${item.contact?.name} ${item.contact?.phone} ${item.contact?.email} ${item.contact?.whatsappUsername} ${item.subject}`.toLowerCase().includes(search.toLowerCase()));
  useEffect(() => {
    setDetail(null); setError('');
    if (!selected) return;
    const controller = new AbortController(); let timer;
    const load = async () => {
      try {
        const result = await apiRequest(`/api/workspace/conversations/${encodeURIComponent(selected)}`, token, { signal: controller.signal });
        if (!controller.signal.aborted) { setDetail(result); setError(''); }
      } catch (error) {
        if (controller.signal.aborted) return;
        setError(error.message);
        if (error.status === 401) { onExpired(); return; }
      }
      if (!controller.signal.aborted) timer = setTimeout(load, 5000);
    };
    load(); return () => { controller.abort(); clearTimeout(timer); };
  }, [selected, token, onExpired, reload]);
  async function act(kind) {
    setSending(true); setActionError('');
    const conversationId = selected;
    try {
      let body;
      if (kind === 'reply') {
        if (!attempt.current || attempt.current.message !== draft.trim() || attempt.current.conversationId !== selected) attempt.current = { conversationId: selected, message: draft.trim(), requestId: crypto.randomUUID() };
        body = { message: attempt.current.message, requestId: attempt.current.requestId };
      } else body = { mode: detail.aiStatus === 'ai-handling' ? 'human' : 'automatic' };
      await apiRequest(`/api/whatsapp/conversations/${encodeURIComponent(conversationId)}/${kind}`, token, { body });
      if (kind === 'reply') { setDraft(''); attempt.current = null; }
      setReload(value => value + 1); onChange?.();
    } catch (error) { setActionError(error.message); if (error.status === 401) onExpired(); }
    finally { setSending(false); }
  }
  const lastId = detail?.messages.at(-1)?.id;
  useEffect(() => { bottom.current?.scrollIntoView({ block: 'nearest' }); }, [lastId]);
  return <>
    <div className="live-filters"><label>Channel<select value={channel} onChange={e => setChannel(e.target.value)}><option value="all">All channels</option><option value="whatsapp">WhatsApp</option><option value="email">Email</option></select></label><label>Search<input value={search} onChange={e => setSearch(e.target.value)} placeholder="Name, number or email"/></label></div>
    <div className="wa-inbox panel"><aside className="wa-thread-list" aria-label="Conversations"><h2>Recent conversations <span>{shown.length}</span></h2>
      {shown.map(item => <button key={item.id} disabled={sending} className={`wa-thread ${selected === item.id ? 'selected' : ''}`} onClick={() => onSelect(item.id)} aria-pressed={selected === item.id}>
        <strong>{item.contact?.name || 'Contact'}</strong><span>{item.channel} · {item.channel === 'email' ? item.contact?.email : (item.contact?.phone || item.contact?.whatsappUsername || 'WhatsApp contact')}</span><p>{item.preview}</p><small>{date(item.lastAt)}</small>
      </button>)}
      {!shown.length && <p className="wa-empty">{search || channel !== 'all' ? 'No conversations match this filter.' : 'No conversations yet. Incoming messages from connected channels will appear here.'}</p>}
      {conversations.length >= 100 && <p className="wa-empty">Showing the latest 100 conversations.</p>}
    </aside><section className="wa-chat" aria-label="Message history">
      {error && <div className="wa-error" role="alert">{error}</div>}
      {detail ? <><header><div><h2>{detail.contact?.name || 'Contact'}</h2><span>{detail.channel === 'email' ? detail.contact?.email : (detail.contact?.phone || detail.contact?.whatsappUsername || 'WhatsApp contact')}</span></div><span className="wa-handling">{detail.aiStatus === 'ai-handling' ? 'Automatic handling' : 'Human handling'}</span></header>
        <div className="wa-messages" role="log" aria-label="Messages" aria-live="polite">
          {detail.messages.length >= detail.limit && <p className="wa-empty">Latest {detail.limit} messages.</p>}
          {detail.messages.map(message => <article key={message.id} className={`wa-message ${message.author === 'guest' ? 'inbound' : 'outbound'}`}>
            <b>{message.author === 'guest' ? detail.contact?.name || 'Contact' : message.author === 'ai' ? 'AutoLogX' : message.staffName || 'Your team'}</b><p>{message.body}</p>
            <small>{date(message.at)}{message.deliveryStatus && ` · ${message.deliveryStatus}`}</small>
          </article>)}<div ref={bottom}/>
        </div>{detail.channel === 'whatsapp' && canReply ? <footer className="manual-compose">
          <div className="live-actions"><button className="btn btn-outline" disabled={sending} onClick={() => act('handling')}>{detail.aiStatus === 'ai-handling' ? 'Take over manually' : 'Resume automatic handling'}</button></div>
          <p>Reply to {detail.contact?.phone || detail.contact?.whatsappUsername || detail.contact?.name || 'this WhatsApp contact'}. Sending a manual reply pauses automatic replies for this conversation.</p>
          {actionError && <div className="wa-error" role="alert">{actionError}</div>}
          <form onSubmit={event => { event.preventDefault(); act('reply'); }}><label>Message<textarea rows={3} maxLength={4096} required value={draft} disabled={sending} onChange={event => setDraft(event.target.value)} placeholder="Write your WhatsApp reply"/></label><button className="btn btn-primary" disabled={sending || !draft.trim()}>{sending ? 'Working…' : 'Send WhatsApp message'}</button></form>
          <small>Ask the customer to message first if the 24-hour reply window has closed. Messages update every five seconds.</small>
        </footer> : <footer>Message history updates every five seconds.</footer>}
      </> : <div className="wa-placeholder"><MessageSquareText size={36}/><h2>{selected && !error ? 'Loading conversation…' : 'Your customer conversations'}</h2><p>Select a conversation to view received messages and recorded replies.</p></div>}
    </section></div>
  </>;
}
