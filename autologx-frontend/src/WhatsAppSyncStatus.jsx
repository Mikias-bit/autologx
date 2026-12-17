import React, { useEffect, useState } from 'react';
import { apiRequest } from './api';

const labels = { 'not-started': 'Not started', requesting: 'Request in progress', requested: 'Waiting for Meta', receiving: 'Importing', received: 'Data received', complete: 'Complete', 'not-shared': 'History sharing declined', failed: 'Request rejected — can retry within the sync window', 'needs-review': 'Delivery unconfirmed — contact support' };
export default function WhatsAppSyncStatus({ connection, token, canManage, onChange }) {
  const [data, setData] = useState(connection), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { setData(connection); }, [connection]);
  const path = `/api/whatsapp/connections/${encodeURIComponent(connection.id)}/sync`;
  const pending = data.sync && ['requesting', 'requested', 'receiving'].some(state => [data.sync.contacts, data.sync.history].includes(state));
  useEffect(() => {
    if (!canManage || !pending) return;
    let active = true;
    const controller = new AbortController();
    const timer = setInterval(() => {
      apiRequest(path, token, { signal: controller.signal }).then(next => { if (active) setData(current => ({ ...current, ...next })); }).catch(e => { if (active) setError(e.message); });
    }, 10000);
    return () => { active = false; clearInterval(timer); controller.abort(); };
  }, [path, token, canManage, pending]);
  async function refresh(resume = false) {
    setBusy(true); setError('');
    try { if (resume) await apiRequest(path, token, { body: {} }); const next = await apiRequest(path, token); setData(current => ({ ...current, ...next })); await onChange(); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  if (!data.sync && !data.lastError) return null;
  const sync = data.sync;
  return <div className="wa-sync-status">
    {data.lastError && <p role="status">{data.lastError}</p>}
    {sync && <><h3>WhatsApp Business app sync</h3><div aria-live="polite"><p>Contacts: {labels[sync.contacts] || sync.contacts}</p><p>Chat history: {labels[sync.history] || sync.history}{sync.historyProgress > 0 ? ` (${sync.historyProgress}%)` : ''}</p></div>
      {sync.historyProgress > 0 && <progress aria-label="Chat history synchronization" value={sync.historyProgress} max="100"/>}
      {pending && <p>Keep WhatsApp Business open on your phone. Shared data may take several minutes to arrive.</p>}
      {sync.expiresAt && !['complete', 'not-shared'].includes(sync.history) && <p>Initial sync window ends {new Date(sync.expiresAt).toLocaleString()}.</p>}
      {!sync.expiresAt && <p>The original sync window is unknown. Contact support before repeating signup.</p>}
      {sync.error && <p>{sync.error}</p>}
      {sync.needsReview && <p>A sync request may already have reached Meta. Refresh status or contact support; do not repeat signup to retry it.</p>}
      {(sync.contactRequestId || sync.historyRequestId) && <details><summary>Sync references for support</summary>{sync.contactRequestId && <p>Contacts: {sync.contactRequestId}</p>}{sync.historyRequestId && <p>History: {sync.historyRequestId}</p>}</details>}
    </>}
    {error && <p className="wa-error" role="alert">{error}</p>}
    {canManage && <div className="live-actions"><button type="button" className="btn btn-outline" disabled={busy} onClick={() => refresh()}>Refresh sync status</button>{sync?.canResume && <button type="button" className="btn btn-outline" disabled={busy} onClick={() => refresh(true)}>Resume pending sync</button>}</div>}
  </div>;
}
