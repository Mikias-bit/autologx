import React, { useCallback, useEffect, useState } from 'react';
import { acceptInvite, exchangeIdentitySession, hasCallback, identityCallback, identityLogin, sdk } from './identity';
import { apiRequest } from './api';

export default function AuthGate({ children }) {
  const [session, setSession] = useState(null);
  const [mode, setMode] = useState('signin');
  const [invite, setInvite] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  async function finish(result) {
    const workspace = await apiRequest('/api/workspace', result.token);
    const onboarding = result.user.role === 'manager' ? await apiRequest('/api/onboarding/status', result.token) : null;
    setSession({ ...result, workspace, onboardingRequired: Boolean(onboarding && !onboarding.complete) });
    setPassword(''); setConfirm(''); setInvite(''); setMode('signin');
  }
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        if (hasCallback()) {
          const result = await identityCallback();
          if (!active) return;
          if (result?.type === 'invite' && result.token) { setInvite(result.token); setMode('invite'); }
          else if (result?.type === 'recovery') setMode('recovery');
          else if (result?.user) await finish(await exchangeIdentitySession());
        } else if (await sdk.getUser()) await finish(await exchangeIdentitySession());
      } catch (e) { if (active) setError(e.message); }
      finally { if (active) setBusy(false); }
    })();
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!session) return;
    let active = true;
    const timer = setInterval(async () => {
      try {
        const renewed = await exchangeIdentitySession();
        if (active) setSession(current => current ? { ...current, ...renewed, onboardingRequired: current.onboardingRequired } : null);
      } catch { if (active) { setSession(null); setError('Your session expired. Please sign in again.'); } }
    }, 20 * 60 * 1000);
    return () => { active = false; clearInterval(timer); };
  }, [session?.user.id]);
  const logout = useCallback(async () => {
    setSession(null); setPassword(''); setConfirm(''); setInvite(''); setMode('signin');
    localStorage.removeItem('autologx_screen');
    try { await sdk.logout(); } catch { setError('Signed out of AutoLogX. Identity sign-out could not complete; close this browser on a shared device.'); }
  }, []);
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      if (mode === 'forgot') {
        await sdk.requestPasswordRecovery(email.trim());
        setNotice('If this email has an account, you will receive a password reset link.');
        return;
      }
      if (mode !== 'signin' && (password.length < 12 || password !== confirm)) throw new Error('Use at least 12 characters and enter the same password twice.');
      if (mode === 'invite') await finish(await acceptInvite(invite, password));
      else if (mode === 'recovery') { await sdk.updateUser({ password }); await finish(await exchangeIdentitySession()); }
      else await finish(await identityLogin(email, password));
    } catch (e) { setError(e.message || 'Sign-in failed. Please try again.'); }
    finally { setBusy(false); }
  }
  if (session) return children({ session, logout });
  return <div className="login-screen"><section className="login-left"><div className="logo logo-light">autologx.</div><div className="login-hero"><span className="eyebrow">YOUR DEALERSHIP, CONNECTED</span><h1>Every conversation.<br/>A better next step.</h1><p>Connect your sales mailbox and WhatsApp, qualify inquiries, and keep your team in control.</p></div><p>Access is by invitation from your AutoLogX administrator.</p></section><section className="login-right"><form className="login-form" onSubmit={submit}><span className="eyebrow">WELCOME TO AUTOLOGX</span><h2>{mode === 'invite' ? 'Accept your invitation' : mode === 'recovery' ? 'Choose a new password' : mode === 'forgot' ? 'Reset your password' : 'Sign in to your dealership'}</h2><p>{mode === 'invite' ? 'Set your password to open your approved dealership and guided setup.' : 'Use the email address that received your invitation.'}</p>
    {error && <div className="wa-error" role="alert">{error}</div>}{notice && <p role="status">{notice}</p>}
    {['signin', 'forgot'].includes(mode) && <label>Email address<input type="email" required autoComplete="username" value={email} onChange={e => setEmail(e.target.value)}/></label>}
    {mode !== 'forgot' && <label>Password<input type="password" required minLength={mode === 'signin' ? 1 : 12} autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} value={password} onChange={e => setPassword(e.target.value)}/></label>}
    {['invite', 'recovery'].includes(mode) && <label>Confirm password<input type="password" required autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)}/></label>}
    <button className="btn btn-primary full" disabled={busy}>{busy ? 'Please wait…' : mode === 'forgot' ? 'Send reset link' : mode === 'invite' ? 'Accept invitation' : mode === 'recovery' ? 'Save password' : 'Sign in'}</button>
    <button type="button" className="link-btn" disabled={busy} onClick={() => { setMode(mode === 'signin' ? 'forgot' : 'signin'); setPassword(''); setConfirm(''); setError(''); }}>{mode === 'signin' ? 'Forgot password?' : 'Back to sign in'}</button><p className="muted">Need access? Ask your AutoLogX administrator for an invitation.</p>
  </form></section></div>;
}
