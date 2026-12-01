import SetupWizard from './SetupWizard';
import React, { useCallback, useEffect, useState } from 'react';
import { LayoutDashboard, MessageSquareText, Users, CalendarDays, CarFront, FileText, Bot, ChartNoAxesCombined, PlugZap, Settings, LogOut, Menu, X, RefreshCw, LockKeyhole } from 'lucide-react';
import { apiRequest } from './api';
import Conversations from './Conversations';
import Integrations from './Integrations';
import './style.css';
import './whatsapp.css';
import './workspace.css';

const nav = [['Overview', LayoutDashboard], ['Conversations', MessageSquareText], ['Leads', Users], ['Appointments', CalendarDays], ['Inventory', CarFront], ['Offers', FileText], ['AI Agent', Bot], ['Analytics', ChartNoAxesCombined], ['Integrations', PlugZap], ['Team', Users], ['Settings', Settings], ['Setup wizard', PlugZap]];
const date = value => value ? new Date(value).toLocaleString() : '—';
const initials = name => (name || '').split(/\s+/).filter(Boolean).slice(0, 2).map(word => word[0]).join('').toUpperCase();
const titleCase = value => String(value || '').replace(/_/g, ' ');
function Logo({ light = false }) { return <div className={`logo ${light ? 'logo-light' : ''}`}><img src={light ? '/autologx-logo-light.png' : '/autologx-logo-dark.png'} alt="Autologx"/></div>; }
function Empty({ title, children, action }) { return <section className="panel live-empty"><h2>{title}</h2><p>{children}</p>{action}</section>; }
function Metrics({ items }) { return <div className="metrics">{items.map(([label, value]) => <section className="metric" key={label}><span>{label}</span><strong>{value ?? '—'}</strong></section>)}</div>; }
function LeadTable({ rows, onOpen, onClaim, canClaim, pending }) {
  if (!rows.length) return <Empty title="No leads yet">Leads appear when your connected channels process customer inquiries.</Empty>;
  return <section className="panel table-scroll"><table><thead><tr><th>Customer</th><th>Vehicle reference</th><th>Score</th><th>Status</th><th>Updated</th><th>Actions</th></tr></thead><tbody>{rows.map(lead => <tr key={lead.id}>
    <td><b>{lead.contact?.name || 'Contact'}</b><small className="live-block">{lead.contact?.phone || lead.contact?.email || ''}</small></td><td>{lead.facts?.vehicleId || 'Not provided'}</td>
    <td>{lead.scoring?.score ?? '—'}</td><td>{lead.facts?.optedOut ? 'Opted out' : lead.handoffStatus === 'claimed' ? 'Human handling' : lead.scoring?.qualified ? 'Qualified' : 'Qualifying'}</td><td>{date(lead.updatedAt)}</td>
    <td><div className="live-actions"><button className="btn btn-outline" onClick={() => onOpen(lead.conversationId)}>View</button>{canClaim && lead.handoffStatus !== 'claimed' && <button className="btn btn-outline" disabled={Boolean(pending)} onClick={() => onClaim(lead.id)}>Take over</button>}</div></td>
  </tr>)}</tbody></table></section>;
}
function WorkspaceSettings({ data, token, onChange, onExpired }) {
  const [name, setName] = useState(data.dealer.name); const [email, setEmail] = useState(data.dealer.email || '');
  const [error, setError] = useState(''); const [saved, setSaved] = useState(false); const [busy, setBusy] = useState(false);
  return <section className="panel live-panel live-narrow"><h2>Workspace details</h2><form onSubmit={async event => {
    event.preventDefault(); setBusy(true); setError(''); setSaved(false);
    try { await apiRequest('/api/workspace/settings', token, { method: 'PUT', body: { name, email } }); setSaved(true); onChange(); }
    catch (error) { setError(error.message); if (error.status === 401) onExpired(); } finally { setBusy(false); }
  }}><label>Workspace name<input required maxLength={120} value={name} disabled={data.user.role !== 'manager'} onChange={e => { setName(e.target.value); setSaved(false); }}/></label>
    <label>Business email<input type="email" value={email} disabled={data.user.role !== 'manager'} onChange={e => { setEmail(e.target.value); setSaved(false); }}/></label>
    {error && <div className="wa-error" role="alert">{error}</div>}{saved && <p role="status">Workspace details saved.</p>}
    {data.user.role === 'manager' && <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>}
  </form><hr/><p>Signed in as {data.user.name} ({data.user.email}).</p><p className="muted">Your access token stays in this page’s memory. Sign out or reload to clear it.</p></section>;
}

export default function WorkspaceApp() {
  const [token, setToken] = useState(''); const [credential, setCredential] = useState(''); const [data, setData] = useState(null);
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false); const [pending, setPending] = useState(''); const [notice, setNotice] = useState('');
  const [page, setPage] = useState(() => window.location.pathname === '/onboarding' ? 'Setup wizard' : new URLSearchParams(window.location.search).get('page') === 'Integrations' ? 'Integrations' : 'Overview');
  const [selected, setSelected] = useState(''); const [mobileNav, setMobileNav] = useState(false); const [revision, setRevision] = useState(0);
  const onExpired = useCallback(() => { setToken(''); setData(null); setSelected(''); setError('Please sign in again with a valid workspace access token.'); }, []);
  const refresh = useCallback(() => setRevision(value => value + 1), []);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController(); let timer;
    const load = async () => {
      try {
        const result = await apiRequest('/api/workspace', token, { signal: controller.signal });
        if (!controller.signal.aborted) { setData(result); setError(''); }
      } catch (error) {
        if (controller.signal.aborted) return;
        if (error.status === 401) { onExpired(); return; }
        setError(error.message);
      }
      if (!controller.signal.aborted) timer = setTimeout(load, 15000);
    };
    load(); return () => { controller.abort(); clearTimeout(timer); };
  }, [token, revision, onExpired]);

  async function unlock(event) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const clean = credential.trim().replace(/^Bearer\s+/i, '');
      const result = await apiRequest('/api/workspace', clean);
      setData(result); setToken(clean); setCredential('');
    } catch (error) { setError(error.message); } finally { setBusy(false); }
  }
  async function mutate(name, path, body, method = 'POST') {
    setPending(name); setNotice('');
    try { await apiRequest(path, token, { body, method }); setNotice('Changes saved.'); refresh(); }
    catch (error) { setError(error.message); if (error.status === 401) onExpired(); }
    finally { setPending(''); }
  }
  const openConversation = id => { setSelected(id); setPage('Conversations'); };
  const changePage = next => { setPage(next); setMobileNav(false); setNotice(''); };
  const openIntegrations = <button className="btn btn-primary" onClick={() => changePage('Integrations')}>Manage integrations</button>;

  if (!token || !data) return <div className="live-login"><div className="live-login-brand"><Logo/></div><section className="panel live-login-card"><LockKeyhole size={30}/><h1>Open your AutoLogX workspace</h1><p>Sign in to view your conversations, leads, and connected channels.</p>
    <form onSubmit={unlock}><label>Workspace access token<input type="password" required autoComplete="off" value={credential} onChange={e => setCredential(e.target.value)}/></label>
      {error && <div className="wa-error" role="alert">{error}</div>}<button className="btn btn-primary full" disabled={busy}>{busy ? 'Signing in…' : 'Open workspace'}</button>
    </form><p className="muted">Use the manager token provided for your workspace. Your Meta access token is only used when connecting WhatsApp.</p></section></div>;

  const connectedWhatsApp = data.integrations.whatsapp.find(row => row.connected);
  const canManage = data.user.role === 'manager';
  const canClaim = ['manager', 'advisor'].includes(data.user.role);
  const leadProps = { onOpen: openConversation, onClaim: id => mutate(id, `/api/leads/${encodeURIComponent(id)}/claim`, {}), canClaim, pending };
  const stats = data.counts;
  const qualification = stats.leads ? `${Math.round(stats.qualifiedLeads / stats.leads * 100)}%` : '—';
  const pages = {
    Overview: <>
      <Metrics items={[["Conversations", stats.conversations], ["Incoming messages", stats.receivedMessages], ["Qualified leads", stats.qualifiedLeads], ["Appointment requests", stats.appointmentRequests]]}/>
      <div className="live-overview-grid"><section className="panel live-panel"><h2>Recent conversations</h2>{data.conversations.length ? data.conversations.slice(0, 6).map(item => <button className="live-recent" key={item.id} onClick={() => openConversation(item.id)}><span><b>{item.contact?.name || 'Contact'}</b><small>{item.channel} · {date(item.lastAt)}</small><p>{item.preview}</p></span><MessageSquareText size={20}/></button>) : <p>No conversations yet. Messages will appear when your connected channels receive an inquiry.</p>}<button className="btn btn-outline" onClick={() => changePage('Conversations')}>Open conversations</button></section>
      <section className="panel live-panel"><h2>Your channels</h2><div className="setting-row"><div><b>WhatsApp</b><p>{connectedWhatsApp?.number || 'Not connected'}</p></div><span className={`badge badge-${connectedWhatsApp ? 'success' : 'neutral'}`}>{connectedWhatsApp ? 'Connected' : 'Not connected'}</span></div><div className="setting-row"><div><b>Email</b><p>{data.integrations.email.email || 'Not connected'}</p></div><span className={`badge badge-${data.integrations.email.connected ? 'success' : 'neutral'}`}>{data.integrations.email.connected ? 'Connected' : 'Not connected'}</span></div><p>Automatic replies are {data.automation.autoReply ? 'enabled' : 'paused'}.</p>{openIntegrations}</section></div>
    </>,
    Conversations: <Conversations token={token} conversations={data.conversations} selected={selected} onSelect={setSelected} onExpired={onExpired} canReply={canClaim} onChange={refresh}/>,
    Leads: <><Metrics items={[["Total leads", stats.leads], ["Qualified leads", stats.qualifiedLeads], ["Qualification rate", qualification]]}/><LeadTable rows={data.leads} {...leadProps}/>{stats.leads > data.leads.length && <p className="muted">Showing the latest {data.leads.length} of {stats.leads} leads.</p>}</>,
    Appointments: <><div className="notice">These are customer requests awaiting confirmation. No calendar bookings are created automatically.</div>{data.appointmentRequests.length ? <section className="panel table-scroll"><table><thead><tr><th>Customer</th><th>Request</th><th>Vehicle</th><th>Status</th><th>Updated</th><th></th></tr></thead><tbody>{data.appointmentRequests.map(lead => <tr key={lead.id}><td>{lead.contact?.name || 'Contact'}</td><td>{titleCase(lead.facts?.appointmentRequested) || 'Appointment'}</td><td>{lead.facts?.vehicleId || 'Not provided'}</td><td>Awaiting confirmation</td><td>{date(lead.updatedAt)}</td><td><button className="btn btn-outline" onClick={() => openConversation(lead.conversationId)}>View conversation</button></td></tr>)}</tbody></table></section> : <Empty title="No appointment requests">Requests for showroom visits and test drives will appear here when recorded from customer conversations.</Empty>}{stats.appointmentRequests > data.appointmentRequests.length && <p className="muted">Showing the latest {data.appointmentRequests.length} requests.</p>}</>,
    Inventory: <Empty title="Inventory is not connected" action={openIntegrations}>{data.integrations.dms.selected ? `Your selected system is ${data.integrations.dms.label}. ` : ''}Live inventory sync is not available yet. Stock, prices, and availability must be confirmed by your team.</Empty>,
    Offers: <Empty title="Offers are not available yet">Offer creation and sending are not connected. Your team can review customer requirements in Leads and Conversations.</Empty>,
    'AI Agent': <section className="panel live-panel live-narrow"><h2>Automatic replies</h2><div className="setting-row"><div><b>{data.automation.autoReply ? 'Enabled' : 'Paused'}</b><p>Reply to new inquiries on connected channels.</p></div>{canManage && <button className="btn btn-outline" disabled={Boolean(pending)} onClick={() => mutate('automation', '/api/workspace/automation', { autoReply: !data.automation.autoReply }, 'PUT')}>{pending === 'automation' ? 'Saving…' : data.automation.autoReply ? 'Pause replies' : 'Enable replies'}</button>}</div><h3>Current capabilities</h3><p>The assistant collects vehicle references, budget, purchase timeframe, and visit requests using predefined responses. It does not yet provide general AI answers.</p><p>Inventory and calendar connections are unavailable, so availability, pricing, and appointments require your team’s confirmation. Conversations taken over by a person remain under human handling.</p><p>Offers and financing terms are never confirmed automatically.</p></section>,
    Analytics: <><Metrics items={[["Recorded leads", stats.leads], ["Qualified leads", stats.qualifiedLeads], ["Qualification rate", qualification], ["Incoming messages", stats.receivedMessages]]}/><section className="panel live-panel"><h2>Channel activity</h2><p>All-time records for this workspace. Outbound records include drafts and failed sends; delivery status is shown in each conversation.</p>{data.channels.length ? <div className="table-scroll"><table><thead><tr><th>Channel</th><th>Conversations</th><th>Incoming messages</th><th>Outbound records</th></tr></thead><tbody>{data.channels.map(row => <tr key={row.channel}><td>{row.channel}</td><td>{row.conversations}</td><td>{row.received}</td><td>{row.sentOrDrafted}</td></tr>)}</tbody></table></div> : <p>No channel activity recorded yet.</p>}</section></>,
    'Setup wizard': <SetupWizard data={data} token={token} onChange={refresh} onExpired={onExpired} onFinish={() => changePage('Overview')}/>,
    Integrations: <Integrations data={data} token={token} onChange={refresh} onExpired={onExpired}/>,
    Team: canManage ? <section className="panel table-scroll"><table><thead><tr><th>Name</th><th>Email</th><th>Role</th></tr></thead><tbody>{data.team.map(member => <tr key={member.id}><td>{member.name}</td><td>{member.email}</td><td>{member.role}</td></tr>)}</tbody></table>{!data.team.length && <p className="wa-empty">No team members found.</p>}<p className="wa-empty">Team invitations are not available in the app yet.</p></section> : <Empty title="Manager access required">A workspace manager can view the team directory.</Empty>,
    Settings: <WorkspaceSettings data={data} token={token} onChange={refresh} onExpired={onExpired}/>,
  };
  return <div className="app-shell live-shell"><aside className={`sidebar ${mobileNav ? 'show' : ''}`}><div className="sidebar-brand"><Logo light/><button className="mobile-close" aria-label="Close menu" onClick={() => setMobileNav(false)}><X/></button></div>
    <div className="workspace"><div className="workspace-icon">{initials(data.dealer.name)}</div><div><b>{data.dealer.name}</b><small>Dealer workspace</small></div></div><div className="nav-caption">WORKSPACE</div>
    <nav>{nav.map(([name, Icon]) => <button key={name} className={`nav-item ${page === name ? 'selected' : ''}`} aria-current={page === name ? 'page' : undefined} onClick={() => changePage(name)}><Icon size={19}/>{name}</button>)}</nav>
    <div className="sidebar-bottom"><div className="agent-mini"><b>Automatic replies</b><small>{data.automation.autoReply ? 'Enabled' : 'Paused'}</small></div><button className="nav-item" onClick={() => { setToken(''); setData(null); setCredential(''); setSelected(''); setError(''); setPage('Overview'); }}><LogOut size={18}/> Sign out</button></div>
  </aside><div className="main"><header className="topbar"><button className="icon-btn hamburger" aria-label="Open menu" onClick={() => setMobileNav(true)}><Menu size={22}/></button><div className="breadcrumb">Workspace / <b>{page}</b></div><div className="top-actions"><button className="btn btn-outline" onClick={refresh}><RefreshCw size={16}/> Refresh</button><span className="avatar small-avatar">{initials(data.user.name)}</span><span>{data.user.name}</span></div></header>
    <main className="main-content"><div className="page-heading"><div><h1>{page}</h1><p>{data.dealer.name}</p></div><span className="live-updated">Updated {date(data.fetchedAt)}</span></div>
      {error && <div className="wa-error" role="alert">{error} Displayed records may be out of date.</div>}{notice && <div className="notice" role="status">{notice}</div>}
      <React.Fragment key={page}>{pages[page]}</React.Fragment>
    </main><footer className="footer">AutoLogX<span>Connected workspace · Data refreshes every 15 seconds</span></footer>
  </div>{mobileNav && <div className="overlay" onClick={() => setMobileNav(false)}/>}</div>;
}
