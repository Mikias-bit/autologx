import React, { useEffect, useState } from 'react';
import { CheckCircle2, ArrowRight, X } from 'lucide-react';
import { apiRequest } from './api';
import WhatsAppConnectCard from './WhatsAppConnectCard';
import './onboarding.css';

export default function OnboardingWizard({ token, onComplete, onExit }) {
  const [status, setStatus] = useState(null), [workspace, setWorkspace] = useState(null);
  const [stage, setStage] = useState(new URLSearchParams(location.search).has('oauth_status') ? 'checklist' : 'welcome');
  const [open, setOpen] = useState(new URLSearchParams(location.search).has('oauth_status') ? 'email' : null);
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const [profile, setProfile] = useState({ name: '', email: '' });
  const [dms, setDms] = useState({ providerKey: '', otherName: '' });
  const [mail, setMail] = useState({ email: '', imapHost: '', imapPort: '993', smtpHost: '', smtpPort: '465', imapUser: '', smtpUser: '', imapPassword: '', smtpPassword: '' });
  async function reload() {
    const [next, work] = await Promise.all([apiRequest('/api/onboarding/status', token), apiRequest('/api/workspace', token)]);
    setStatus(next); setWorkspace(work); setProfile({ name: work.dealer.name, email: work.dealer.email });
    setDms({ providerKey: next.dms.providerKey || '', otherName: next.dms.otherName || '' });
  }
  useEffect(() => { reload().catch(e => setError(e.message)); }, [token]);
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('oauth_status') === 'error') setError('Email authorization did not finish. Please try connecting again.');
    if (params.has('oauth_status')) history.replaceState(null, '', location.pathname);
  }, []);
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const escape = event => { if (event.key === 'Escape' && !busy) setOpen(null); };
    window.addEventListener('keydown', escape);
    return () => { document.body.style.overflow = previous; window.removeEventListener('keydown', escape); };
  }, [open, busy]);
  async function run(action, close = false) {
    setError(''); setBusy(true);
    try { await action(); await reload(); if (close) setOpen(null); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  async function emailOAuth(provider) {
    await run(async () => {
      const { url } = await apiRequest(`/api/email/oauth/${provider}?redirectBack=%2Fonboarding`, token);
      const target = new URL(url);
      if (target.protocol !== 'https:' || !['accounts.google.com', 'login.microsoftonline.com'].includes(target.hostname)) throw new Error('Email authorization URL is invalid.');
      location.assign(url);
    });
  }
  const rows = status ? [
    { key: 'profile', label: 'Dealership profile', detail: 'Review your approved dealership and contact email.', done: Boolean(workspace?.dealer.name), optional: true },
    ...status.steps.map(step => ({ ...step, detail: step.key === 'dms' ? 'Tell us which dealer management system you use.' : step.key === 'email' ? 'Google Workspace, Microsoft 365 or IMAP / SMTP.' : 'Securely connect your customer number through Meta.' })),
    { key: 'users', label: 'Your team', detail: 'Review the people who can access this dealership.', optional: true, done: true },
    { key: 'ai', label: 'AI reply settings', detail: 'Choose when automatic replies should be enabled.', optional: true, done: true },
  ] : [];
  const current = rows.find(row => row.key === open);
  const save = (path, body) => apiRequest(path, token, { method: 'PUT', body });
  return <div className="onboarding setup-page"><header className="onboard-header"><div className="logo">autologx.</div><span>Dealership setup</span><button className="btn btn-outline" onClick={onExit}>Sign out</button></header>
    <main className="setup-container">
      {error && !open && <div className="wa-error" role="alert">{error}</div>}
      {!status ? <section className="panel"><p>{error ? 'Setup could not be loaded.' : 'Loading your dealership…'}</p><button className="btn btn-outline" onClick={() => run(async () => {})}>Retry</button></section> : stage === 'welcome' ? <section className="setup-welcome"><span className="eyebrow">WELCOME, {workspace?.user.name}</span><h1>Let’s get {status.dealerName} ready.</h1><p>Connect your sales channels and review your dealership in a few guided steps. Your progress is saved, so you can return whenever you need.</p><div className="panel"><h3>Your setup checklist</h3><p>Dealership profile · DMS · Email · WhatsApp · Team · AI settings</p><p className="muted">New dealerships start with automatic replies switched off. You stay in control of when they go live.</p></div><button className="btn btn-primary" onClick={() => setStage('checklist')}>Start setup <ArrowRight size={17}/></button></section> : <>
      <span className="eyebrow">YOUR DEALERSHIP SETUP</span><h1>Ready for your next conversation.</h1><p>Complete the required connections, then open your workspace.</p><div className="setup-progress"><span>{status.steps.filter(s => s.done).length} of {status.steps.length} required steps complete</span><progress max={status.steps.length} value={status.steps.filter(s => s.done).length}/></div>
      <div className="setup-checklist">{rows.map((row, i) => <button className="setup-row" key={row.key} onClick={() => { setOpen(row.key); setError(''); }}><span className={row.done ? 'setup-count checked' : 'setup-count'}>{row.done ? <CheckCircle2 size={21}/> : i + 1}</span><span><b>{row.label}</b><small>{row.detail}</small></span><span className="badge">{row.optional ? 'Review' : row.done ? 'Complete' : 'Required'}</span><ArrowRight size={18}/></button>)}</div>
      <div className="setup-bottom"><button className="btn btn-outline" disabled={busy} onClick={() => run(async () => {})}>Refresh status</button><button className="btn btn-primary" disabled={busy || !status.readyToComplete} onClick={() => run(async () => { await apiRequest('/api/onboarding/complete', token, { body: {} }); onComplete(workspace); })}>Open workspace <ArrowRight size={16}/></button></div><p className="muted">DMS selection records your software; stock synchronization and calendar booking are not connected by this wizard.</p></>}
    </main>
    {open && current && <div className="setup-modal-backdrop"><section className="setup-modal" role="dialog" aria-modal="true" aria-labelledby="setup-title"><header><div><span className="eyebrow">DEALERSHIP SETUP</span><h2 id="setup-title">{current.label}</h2></div><button autoFocus className="icon-btn" aria-label="Close setup step" disabled={busy} onClick={() => setOpen(null)}><X/></button></header>
      {error && <div className="wa-error" role="alert">{error}</div>}
      {open === 'profile' && <form onSubmit={e => { e.preventDefault(); run(() => save('/api/workspace/settings', profile), true); }}><label>Dealership name<input required maxLength={120} value={profile.name} onChange={e => setProfile({ ...profile, name: e.target.value })}/></label><label>Business email<input type="email" value={profile.email} onChange={e => setProfile({ ...profile, email: e.target.value })}/></label><button className="btn btn-primary" disabled={busy}>Save profile</button></form>}
      {open === 'dms' && <form onSubmit={e => { e.preventDefault(); run(() => save('/api/onboarding/dms', { providerKey: dms.providerKey, ...(['other', 'in_house'].includes(dms.providerKey) ? { otherName: dms.otherName } : {}) }), true); }}><p>Which DMS do you use? You can also choose “We do not use a DMS”.</p><label>Dealer management system<select required value={dms.providerKey} onChange={e => setDms({ providerKey: e.target.value, otherName: '' })}><option value="">Choose your system</option>{workspace.integrations.dmsOptions.map(option => <option key={option.key} value={option.key}>{option.label}</option>)}</select></label>{['other', 'in_house'].includes(dms.providerKey) && <label>Software name<input required maxLength={120} value={dms.otherName} onChange={e => setDms({ ...dms, otherName: e.target.value })}/></label>}<p className="muted">This saves your selection. It does not activate inventory synchronization.</p><button className="btn btn-primary" disabled={busy}>Save selection</button></form>}
      {open === 'whatsapp' && <WhatsAppConnectCard token={token} connection={workspace?.integrations.whatsapp.find(row => row.targetType !== 'internal')} connected={status.whatsapp.connected} number={status.whatsapp.phoneNumber} canManage={workspace?.user.role === 'manager'} onConnected={reload}/>}
      {open === 'email' && <>{status.email.connected ? <><p className="setup-success">Connected: {status.email.email}</p><p>Your mailbox authorization is saved.</p><button className="btn btn-outline" disabled={busy} onClick={() => run(() => apiRequest('/api/email/disconnect', token, { body: {} }))}>Disconnect mailbox</button></> : <><p>Connect the mailbox your sales team uses.</p><div className="setup-actions">{[['google', 'Google Workspace'], ['microsoft', 'Microsoft 365']].map(([key, label]) => <button key={key} className="btn btn-outline" disabled={busy || !workspace.integrations.email.canConnect[key]} onClick={() => emailOAuth(key)}>{label}</button>)}</div><details><summary>Connect another mailbox with IMAP / SMTP</summary><form onSubmit={e => { e.preventDefault(); run(async () => { await apiRequest('/api/email/test-connection', token, { body: mail }); setMail(current => ({ ...current, imapPassword: '', smtpPassword: '' })); }, true); }}><label>Email address<input required type="email" value={mail.email} onChange={e => setMail({ ...mail, email: e.target.value })}/></label><div className="form-grid">{[['imapHost', 'IMAP server'], ['smtpHost', 'SMTP server'], ['imapUser', 'IMAP username (defaults to email)'], ['smtpUser', 'SMTP username (defaults to email)'], ['imapPassword', 'IMAP password'], ['smtpPassword', 'SMTP password']].map(([key, label]) => <label key={key}>{label}<input required={!key.endsWith('User')} autoComplete="off" type={key.endsWith('Password') ? 'password' : 'text'} value={mail[key]} onChange={e => setMail({ ...mail, [key]: e.target.value })}/></label>)}<label>IMAP port<select value={mail.imapPort} onChange={e => setMail({ ...mail, imapPort: e.target.value })}><option>993</option><option>143</option></select></label><label>SMTP port<select value={mail.smtpPort} onChange={e => setMail({ ...mail, smtpPort: e.target.value })}><option>465</option><option>587</option></select></label></div><button className="btn btn-primary" disabled={busy}>Verify and save mailbox</button></form></details><p className="muted">Unavailable providers need administrator configuration before connecting.</p></>}</>}
      {open === 'users' && <><p>These accounts belong to your approved dealership. Ask your AutoLogX administrator to arrange additional access.</p>{workspace.team.map(user => <div className="team-row" key={user.id}><div><b>{user.name}</b><small>{user.email}</small></div><span className="badge">{user.role}</span></div>)}</>}
      {open === 'ai' && <><p>Automatic replies are currently <b>{workspace.automation.autoReply ? 'enabled' : 'disabled'}</b>. Enable them when you are ready for AutoLogX to handle incoming inquiries.</p><button className="btn btn-primary" disabled={busy} onClick={() => run(() => save('/api/workspace/automation', { autoReply: !workspace.automation.autoReply }))}>{workspace.automation.autoReply ? 'Turn off automatic replies' : 'Enable automatic replies'}</button></>}
      <footer><button className="btn btn-outline" disabled={busy} onClick={() => setOpen(null)}>Back to checklist</button></footer>
    </section></div>}
  </div>;
}
