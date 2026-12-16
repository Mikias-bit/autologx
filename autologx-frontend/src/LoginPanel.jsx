import React from 'react';
import './login.css';

const titles = {
  'verification-sent': 'Check your email', verify: 'Confirm your trial request', verified: 'Your email is verified',
  signin: 'Sign in to your dealership', invited: 'Have an invitation?', invite: 'Accept your invitation',
  forgot: 'Reset your password', recovery: 'Choose a new password', request: 'Request access to AutoLogX', requested: 'Your request has been received',
};
const descriptions = {
  'verification-sent': 'If your request is eligible, a verification link will arrive shortly. Check your spam folder too. Links expire after one hour. You can request another after five minutes. Existing users should sign in or reset their password.',
  verify: 'Confirm your name and company to create a separate 14-day trial workspace. We will then email a link to create your password. A company name does not give access to an existing workspace.',
  verified: 'Follow the instructions below to continue.',
  signin: 'Already have an account? Sign in with your email address and password.',
  invited: 'Open the invitation email from AutoLogX and follow its link to set your password.',
  invite: 'Set your password to open your approved dealership and guided setup.',
  forgot: 'Enter your account email address to receive a password reset link.',
  recovery: 'Choose a new password for your existing account.',
  request: 'No existing account or invitation? Tell us who you are and which organization you represent.',
  requested: 'Your details have been saved for review. Once approved, you will receive an invitation by email. This request does not yet give you access.',
};

export default function LoginPanel({ mode, busy, error, notice, form, onFieldChange, onModeChange, onSubmit }) {
  const field = (key, label, props) => <label>{label}<input name={key} value={form[key] || ''} onChange={event => onFieldChange(key, event.target.value)} {...props}/></label>;
  const hasForm = ['signin', 'invite', 'forgot', 'recovery', 'request', 'verify'].includes(mode);
  return <div className="login-screen"><section className="login-left"><div className="logo logo-light"><img src="/autologx-logo-light.png" alt="AutoLogX"/></div><div className="login-hero"><span className="eyebrow">YOUR DEALERSHIP, CONNECTED</span><h1>Every conversation.<br/>A better next step.</h1><p>Connect your sales mailbox and WhatsApp, qualify inquiries, and keep your team in control.</p></div><p>New to AutoLogX? Request access with your company email.</p></section>
    <section className="login-right"><div className="login-form"><span className="eyebrow">WELCOME TO AUTOLOGX</span>
      <div className="login-choices" role="group" aria-label="Choose how to sign in">
        <button type="button" className={`login-choice ${['signin', 'forgot', 'recovery'].includes(mode) ? 'selected' : ''}`} aria-pressed={['signin', 'forgot', 'recovery'].includes(mode)} disabled={busy} onClick={() => onModeChange('signin')}><strong>Existing users</strong><span>Sign in to your account</span></button>
        <button type="button" className={`login-choice ${['invited', 'invite'].includes(mode) ? 'selected' : ''}`} aria-pressed={['invited', 'invite'].includes(mode)} disabled={busy} onClick={() => onModeChange('invited')}><strong>Invited users</strong><span>Activate your account</span></button>
      </div>
      <h2>{titles[mode]}</h2><p>{descriptions[mode]}</p>
      {error && <div className="wa-error" role="alert">{error}</div>}{notice && <p className="login-notice" role="status">{notice}</p>}
      {mode === 'invited' && <div className="login-invite-help"><p>Check your inbox and spam folder for the invitation link. If you have already set a password, choose <b>Existing users</b>.</p><p>No invitation yet? Use the request-access form below.</p></div>}
      {mode === 'requested' && <p className="login-notice" role="status">Access request submitted. Please wait for an invitation before trying to sign in.</p>}
      {hasForm && <form onSubmit={onSubmit}>
        {['request', 'verify'].includes(mode) && <>{field('name', 'Full name', { required: true, maxLength: 120, autoComplete: 'name' })}{field('organization', 'Organization', { required: true, maxLength: 200, autoComplete: 'organization' })}{field('companyAddress', 'Company address (optional)', { maxLength: 500, autoComplete: 'street-address' })}<small>An address helps us understand your business; it is not proof of company ownership.</small></>}
        {mode === 'verify' && <p>Email: {form.email}</p>}
        {['signin', 'forgot', 'request'].includes(mode) && field('email', 'Email address', { type: 'email', required: true, maxLength: 254, autoComplete: mode === 'request' ? 'email' : 'username' })}
        {['signin', 'invite', 'recovery'].includes(mode) && field('password', 'Password', { type: 'password', required: true, minLength: mode === 'signin' ? 1 : 12, autoComplete: mode === 'signin' ? 'current-password' : 'new-password' })}
        {['invite', 'recovery'].includes(mode) && field('confirm', 'Confirm password', { type: 'password', required: true, autoComplete: 'new-password' })}
        <button className="btn btn-primary full" disabled={busy}>{busy ? 'Please wait…' : mode === 'verify' ? 'Verify email and start trial' : mode === 'request' ? 'Submit access request' : mode === 'forgot' ? 'Send reset link' : mode === 'invite' ? 'Accept invitation' : mode === 'recovery' ? 'Save password' : 'Sign in'}</button>
      </form>}
      {mode === 'signin' && <button type="button" className="link-btn" disabled={busy} onClick={() => onModeChange('forgot')}>Forgot password?</button>}
      {!['request', 'requested', 'verify', 'verified'].includes(mode) && <div className="login-request"><p>No account or invitation?</p><button type="button" className="btn btn-outline full" disabled={busy} onClick={() => onModeChange('request')}>Request access</button></div>}
      {['forgot', 'request', 'requested', 'recovery', 'verify', 'verified', 'verification-sent'].includes(mode) && <button type="button" className="link-btn" disabled={busy} onClick={() => onModeChange('signin')}>Back to sign in</button>}
    </div></section>
  </div>;
}
