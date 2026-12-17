import { createHash, timingSafeEqual } from 'node:crypto';

export function createInviteHandler({ env = process.env, request = fetch, logger = console } = {}) {
  const reply = (statusCode, data) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(data) });
  const failure = (statusCode, definitelyNotSent, code, identityStatus) => {
    logger.error('AutoLogX invitation failed', { code, ...(identityStatus ? { identityStatus } : {}) });
    return reply(statusCode, { definitelyNotSent, code });
  };
  return async (event, context) => {
    if (event.httpMethod !== 'POST') return reply(405, { definitelyNotSent: true });
    const secret = env.AUTOLOGX_INVITE_BRIDGE_SECRET;
    const supplied = /^Bearer (\S+)$/.exec(event.headers?.authorization || event.headers?.Authorization || '')?.[1] || '';
    const hash = value => createHash('sha256').update(value).digest();
    if (!secret || secret.length < 32) return failure(503, true, 'bridge_not_configured');
    if (!timingSafeEqual(hash(secret), hash(supplied))) return failure(403, true, 'bridge_unauthorized');
    if (event.isBase64Encoded || (event.body || '').length > 1000) return reply(400, { definitelyNotSent: true });
    let input;
    try { input = JSON.parse(event.body || '{}'); } catch { return reply(400, { definitelyNotSent: true }); }
    if (typeof input.email !== 'string' || input.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email)) return reply(400, { definitelyNotSent: true });
    // Netlify supplies this privileged operator context to its server functions.
    // It is never returned to the browser or accepted from the request body.
    const identity = context?.clientContext?.identity;
    let endpoint;
    try {
      const site = new URL(env.NETLIFY_IDENTITY_SITE_URL || env.URL);
      endpoint = new URL(identity?.url);
      if (site.protocol !== 'https:' || endpoint.origin !== site.origin || endpoint.pathname.replace(/\/$/, '') !== '/.netlify/identity' || !identity?.token) throw new Error();
    } catch { return failure(503, true, 'identity_not_configured'); }
    try {
      const response = await request(`${endpoint.href.replace(/\/$/, '')}/invite`, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
        headers: { Authorization: `Bearer ${identity.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ email: input.email }) });
      if (!response.ok) return failure(502, response.status >= 400 && response.status < 500 && response.status !== 408, 'identity_rejected', response.status);
      const user = await response.json();
      if (!user.id) return failure(502, false, 'identity_invalid_response');
      return reply(200, { sent: true, userId: user.id });
    } catch { return failure(502, false, 'identity_unconfirmed'); }
  };
}
export const handler = createInviteHandler();
