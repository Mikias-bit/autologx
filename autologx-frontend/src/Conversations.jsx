import React, { useEffect, useRef, useState } from 'react';
import { MessageSquareText } from 'lucide-react';
import { apiRequest } from './api';

const date = value => value ? new Date(value).toLocaleString() : '';
export default function Conversations({ token, conversations, selected, onSelect, onExpired }) {
  const [channel, setChannel] = useState('all');
  const [search, setSearch] = useState('');
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState('');
  const bottom = useRef(null);
  const shown = conversations.filter(item => (channel === 'all' || item.channel === channel) && `${item.contact?.name} ${item.contact?.phone} ${item.contact?.email} ${item.subject}`.toLowerCase().includes(search.toLowerCase()));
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
  }, [selected, token, onExpired]);
  const lastId = detail?.messages.at(-1)?.id;
  useEffect(() => { bottom.current?.scrollIntoView({ block: 'nearest' }); }, [lastId]);
  return <>
    <div className="live-filters"><label>Channel<select value={channel} onChange={e => setChannel(e.target.value)}><option value="all">All channels</option><option value="whatsapp">WhatsApp</option><option value="email">Email</option></select></label><label>Search<input value={search} onChange={e => setSearch(e.target.value)} placeholder="Name, number or email"/></label></div>
    <div className="wa-inbox panel"><aside className="wa-thread-list" aria-label="Conversations"><h2>Recent conversations <span>{shown.length}</span></h2>
      {shown.map(item => <button key={item.id} className={`wa-thread ${selected === item.id ? 'selected' : ''}`} onClick={() => onSelect(item.id)} aria-pressed={selected === item.id}>
        <strong>{item.contact?.name || 'Contact'}</strong><span>{item.channel} · {item.channel === 'email' ? item.contact?.email : item.contact?.phone}</span><p>{item.preview}</p><small>{date(item.lastAt)}</small>
      </button>)}
      {!shown.length && <p className="wa-empty">{search || channel !== 'all' ? 'No conversations match this filter.' : 'No conversations yet. Incoming messages from connected channels will appear here.'}</p>}
      {conversations.length >= 100 && <p className="wa-empty">Showing the latest 100 conversations.</p>}
    </aside><section className="wa-chat" aria-label="Message history">
      {error && <div className="wa-error" role="alert">{error}</div>}
      {detail ? <><header><div><h2>{detail.contact?.name || 'Contact'}</h2><span>{detail.channel === 'email' ? detail.contact?.email : detail.contact?.phone}</span></div><span className="wa-handling">{detail.aiStatus === 'ai-handling' ? 'Automatic handling' : 'Human handling'}</span></header>
        <div className="wa-messages" role="log" aria-label="Messages" aria-live="polite">
          {detail.messages.length >= detail.limit && <p className="wa-empty">Latest {detail.limit} messages.</p>}
          {detail.messages.map(message => <article key={message.id} className={`wa-message ${message.author === 'guest' ? 'inbound' : 'outbound'}`}>
            <b>{message.author === 'guest' ? detail.contact?.name || 'Contact' : message.author === 'ai' ? 'AutoLogX' : message.staffName || 'Your team'}</b><p>{message.body}</p>
            <small>{date(message.at)}{message.deliveryStatus && ` · ${message.deliveryStatus}`}</small>
          </article>)}<div ref={bottom}/>
        </div><footer>Message history updates every five seconds. Manual replies are not available in this view.</footer>
      </> : <div className="wa-placeholder"><MessageSquareText size={36}/><h2>{selected && !error ? 'Loading conversation…' : 'Your customer conversations'}</h2><p>Select a conversation to view received messages and recorded replies.</p></div>}
    </section></div>
  </>;
}
