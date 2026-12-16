import React, { useCallback, useEffect, useState } from 'react';
import { acceptInvite, exchangeIdentitySession, hasCallback, identityCallback, identityLogin, sdk } from './identity';
import { apiRequest } from './api';
import LoginPanel from './LoginPanel';

export default function AuthGate({ children }) {
  const [session, setSession] = useState(null);
  const [mode, setMode] = useState('signin');
  const [invite, setInvite] = useState('');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [organization, setOrganization] = useState('');
  const [companyAddress, setCompanyAddress] = useState('');
  const [verificationToken] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('trial_token') || '');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  async function finish(result) {
    const workspace = await apiRequest('/api/workspace', result.token);
    const onboarding = result.user.role === 'manager' ? await apiRequest('/api/onboarding/status', result.token) : null;
    setSession({ ...result, workspace, onboardingRequired: Boolean(onboarding && !onboarding.complete && workspace.access?.active !== false) });
    setPassword(''); setConfirm(''); setInvite(''); setMode('signin');
  }
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        if (verificationToken) {
          window.history.replaceState(null, '', window.location.pathname + window.location.search);
          setMode('verify');
          const profile = await apiRequest('/api/auth/trial-verification', null, { body: { token: verificationToken } });
          if (!active) return;
          setName(profile.name); setOrganization(profile.organization); setEmail(profile.email); setCompanyAddress(profile.companyAddress);
        } else if (hasCallback()) {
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
      if (mode === 'verify') {
        const result = await apiRequest('/api/auth/verify-access', null, { body: { token: verificationToken, name: name.trim(), organization: organization.trim(), companyAddress: companyAddress.trim() } });
        setMode('verified'); setNotice(result.message); return;
      }
      if (mode === 'request') {
        const result = await apiRequest('/api/auth/request-access', null, { body: { name: name.trim(), organization: organization.trim(), email: email.trim(), companyAddress: companyAddress.trim() } });
        setMode(result.verificationRequired ? 'verification-sent' : 'requested'); setName(''); setOrganization(''); setCompanyAddress(''); setPassword(''); setConfirm('');
        return;
      }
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
  function changeMode(next) {
    setMode(next === 'invited' && invite ? 'invite' : next);
    setPassword(''); setConfirm(''); setError(''); setNotice('');
  }
  if (session) return children({ session, logout });
  return <LoginPanel mode={mode} busy={busy} error={error} notice={notice}
    form={{ name, organization, companyAddress, email, password, confirm }}
    onFieldChange={(key, value) => ({ name: setName, organization: setOrganization, companyAddress: setCompanyAddress, email: setEmail, password: setPassword, confirm: setConfirm }[key](value))}
    onModeChange={changeMode} onSubmit={submit}/>;
}
