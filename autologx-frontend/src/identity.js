import * as sdk from '@netlify/identity';
import { apiRequest } from './api';

let callback;
export const identityCallback = () => callback ??= sdk.handleAuthCallback();
export const hasCallback = () => /(?:^#|&)(invite_token|recovery_token|confirmation_token|access_token|email_change_token)=/.test(window.location.hash);
export async function exchangeIdentitySession() {
  await sdk.getUser();
  await sdk.refreshSession();
  const raw = document.cookie.split('; ').find(c => c.startsWith('nf_jwt='))?.slice(7);
  if (!raw) throw new Error('Please sign in with your invited email.');
  return apiRequest('/api/auth/identity', decodeURIComponent(raw), { method: 'POST' });
}
export async function identityLogin(email, password) {
  await sdk.login(email.trim(), password);
  return exchangeIdentitySession();
}
export async function acceptInvite(token, password) {
  const user = await sdk.acceptInvite(token, password);
  // Identity 2.0.1 invitation acceptance needs login to establish its cookie.
  if (!user.email) throw new Error('Invitation accepted. Please sign in with your email and new password.');
  return identityLogin(user.email, password);
}
export { sdk };
