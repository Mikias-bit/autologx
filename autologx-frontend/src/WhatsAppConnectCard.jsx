import React, { useState } from 'react';
import { MessageCircle, CheckCircle2, LockKeyhole } from 'lucide-react';
import MetaConnect from './MetaConnect';
import WhatsAppSyncStatus from './WhatsAppSyncStatus';
import './whatsapp-connect.css';

export default function WhatsAppConnectCard({ token, onConnected, connected = false, number = '', canManage = true, connection, children }) {
  const [reconnecting, setReconnecting] = useState(false);
  return <section className="wa-connect-card" aria-label="WhatsApp Business connection">
    <div className="wa-connect-heading">
      <span className="wa-connect-icon"><MessageCircle size={32} aria-hidden="true"/></span>
      <div><h2>WhatsApp Business</h2><p>Connect your dealership’s WhatsApp account</p></div>
      <span className={`badge badge-${connected ? 'success' : 'neutral'}`} role="status">{connected ? 'Connected' : 'Not connected'}</span>
    </div>
    <p className="wa-connect-description">Connect your business number to handle customer inquiries, recommend vehicles and qualify leads through AutoLogX.</p>
    <ul className="wa-connect-benefits">{[
      'Use your own business phone number',
      'Enable AI sales assistance when you are ready',
      'Qualify leads from customer conversations',
      'Collect appointment and test-drive requests for follow-up',
      'Retain ownership of your WhatsApp account',
    ].map(label => <li key={label}><CheckCircle2 size={18} aria-hidden="true"/><span>{label}</span></li>)}</ul>
    {connected && number && <p className="wa-connect-number">Connected number: <strong>{number}</strong></p>}
    {children}
    {connection && <WhatsAppSyncStatus connection={connection} token={token} canManage={canManage} onChange={onConnected}/>}
    {canManage ? <>
      {connected && !reconnecting ? <button type="button" className="btn btn-outline wa-connect-button" onClick={() => setReconnecting(true)}>Reconnect or replace number</button> : <MetaConnect token={token} onConnected={async () => { await onConnected(); setReconnecting(false); }}/>}
      {connected && reconnecting && <button type="button" className="link-btn" onClick={() => setReconnecting(false)}>Close setup</button>}
    </> : <p className="muted">A dealership manager can connect WhatsApp Business.</p>}
    <p className="wa-connect-security"><LockKeyhole size={15} aria-hidden="true"/> Secure authorization through Meta</p>
  </section>;
}
