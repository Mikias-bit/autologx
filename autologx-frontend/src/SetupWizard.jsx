import React, { useEffect, useState } from 'react';
import Integrations from './Integrations';
import { apiRequest } from './api';
const steps = [['dms', 'Inventory system'], ['email', 'Sales email'], ['whatsapp', 'WhatsApp'], ['review', 'Review setup']];
export default function SetupWizard({ data, token, onChange, onExpired, onFinish }) {
  const [step, setStep] = useState(0); const [status, setStatus] = useState(null); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    apiRequest('/api/onboarding/status', token, { signal: controller.signal }).then(setStatus).catch(error => { if (!controller.signal.aborted) { setError(error.message); if (error.status === 401) onExpired(); } });
    return () => controller.abort();
  }, [token, data.fetchedAt, onExpired]);
  if (data.user.role !== 'manager') return <section className="panel live-panel">A workspace manager can complete setup.</section>;
  return <section className="setup-wizard"><p>Connect your dealership’s channels in a few steps. Your progress is saved with each successful connection.</p>
    <div className="setup-progress">{steps.map(([key, label], index) => <button key={key} className={`btn ${step === index ? 'btn-primary' : 'btn-outline'}`} onClick={() => setStep(index)} aria-current={step === index ? 'step' : undefined}>{index + 1}. {label}{status?.steps.find(item => item.key === key)?.done ? ' ✓' : ''}</button>)}</div>
    {error && <div className="wa-error" role="alert">{error}</div>}
    {step < 3 ? <div className={`setup-step-${steps[step][0]}`}><Integrations key={steps[step][0]} data={data} token={token} onChange={onChange} onExpired={onExpired}/></div> : <section className="panel live-panel"><h2>Review your setup</h2>{status ? <>{status.steps.map(item => <div className="setting-row" key={item.key}><b>{item.label}</b><span>{item.done ? 'Complete' : 'Not completed'}</span></div>)}<p>Inventory selection does not enable inventory sync. Email and WhatsApp must be connected to complete the full setup. You can use connected WhatsApp while email setup is pending.</p>{status.complete ? <p>Setup is complete.</p> : <button className="btn btn-primary" disabled={busy || !status.readyToComplete} onClick={async () => { setBusy(true); setError(''); try { setStatus(await apiRequest('/api/onboarding/complete', token, { body: {} })); onChange(); } catch (error) { setError(error.message); if (error.status === 401) onExpired(); } finally { setBusy(false); } }}>{busy ? 'Saving…' : 'Complete setup'}</button>}</> : <p>Loading saved progress…</p>}</section>}
    <div className="setup-footer"><button className="btn btn-outline" disabled={step === 0} onClick={() => setStep(step - 1)}>Previous</button><button className="btn btn-outline" onClick={onFinish}>Continue to workspace</button>{step < 3 && <button className="btn btn-primary" onClick={() => setStep(step + 1)}>Next step</button>}</div>
  </section>;
}
