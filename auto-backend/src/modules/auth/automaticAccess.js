import { createHash, randomBytes } from 'node:crypto';
import nodemailer from 'nodemailer';
import { validateAccessRequest } from './accessRequests.js';
import { identityIssuer } from './netlifyIdentity.js';

const fail = message => Object.assign(new Error(message), { status: 400 });
const hash = token => createHash('sha256').update(token).digest('hex');
const receipt = { received: true, verificationRequired: true };
export function validateTrialProfile(input) {
  if (!input || Object.keys(input).some(key => !['name', 'organization', 'email', 'companyAddress'].includes(key))) throw fail('Enter your name, organization, email and optional company address.');
  const { companyAddress = '', ...profile } = input;
  const data = validateAccessRequest(profile);
  if (typeof companyAddress !== 'string' || companyAddress.length > 500 || /[\u0000-\u001f\u007f]/.test(companyAddress)) throw fail('Enter a company address of at most 500 characters.');
  return { ...data, companyAddress: companyAddress.trim() || null };
}
export function createAutomaticAccess({ db, env = process.env, request = fetch, createTransport = nodemailer.createTransport, now = () => new Date(), logger = console }) {
  function configuration() {
    const origin = new URL(identityIssuer(env.NETLIFY_IDENTITY_SITE_URL)).origin;
    if (!env.ACCESS_SMTP_HOST || !env.ACCESS_SMTP_USER || !env.ACCESS_SMTP_PASSWORD || !env.ACCESS_SMTP_FROM || !env.AUTOLOGX_INVITE_BRIDGE_SECRET || env.AUTOLOGX_INVITE_BRIDGE_SECRET.length < 32) throw new Error('Automatic access is not configured');
    const port = Number(env.ACCESS_SMTP_PORT || 465);
    if (![465, 587].includes(port)) throw new Error('Use SMTP TLS port 465 or 587');
    return { origin, port };
  }
  async function findToken(tx, token) {
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) throw fail('This verification link is invalid or expired. Request a new link.');
    const row = await tx.dealerAccessRequest.findUnique({ where: { verificationTokenHash: hash(token) } });
    if (!row || !row.verificationExpiresAt || row.verificationExpiresAt <= now()) throw fail('This verification link is invalid or expired. Request a new link.');
    return row;
  }
  return {
    async submit(input) {
      const data = validateTrialProfile(input);
      const { origin, port } = configuration();
      const token = randomBytes(32).toString('hex');
      const claimed = await db.$transaction(async tx => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`identity:${data.email}`}))`;
        const row = await tx.dealerAccessRequest.upsert({ where: { email: data.email }, create: data, update: {} });
        // Never restart a trial or overwrite a review decision from an anonymous request.
        if (row.status !== 'pending' || row.verifiedAt) return false;
        const time = now();
        const inWindow = row.verificationWindowStart && +time - +row.verificationWindowStart < 86400000;
        if ((row.verificationSentAt && +time - +row.verificationSentAt < 300000) || (inWindow && row.verificationSendCount >= 5)) return false;
        await tx.dealerAccessRequest.update({ where: { id: row.id }, data: {
          verificationTokenHash: hash(token), verificationExpiresAt: new Date(+time + 3600000), verificationSentAt: time,
          verificationWindowStart: inWindow ? row.verificationWindowStart : time,
          verificationSendCount: inWindow ? row.verificationSendCount + 1 : 1,
        } });
        return true;
      });
      if (!claimed) return receipt;
      const transport = createTransport({ host: env.ACCESS_SMTP_HOST, port, secure: port === 465, requireTLS: true,
        auth: { user: env.ACCESS_SMTP_USER, pass: env.ACCESS_SMTP_PASSWORD }, connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000 });
      try {
        const result = await transport.sendMail({ from: env.ACCESS_SMTP_FROM, to: data.email, subject: 'Verify your email for AutoLogX',
          text: `Confirm your email to request a new AutoLogX trial workspace.\n\n${origin}/#trial_token=${token}\n\nThis link expires in one hour. Open it and confirm your details to receive a password-creation invitation. If you did not request access, ignore this email. No workspace has been created.` });
        if (!result.accepted?.length) throw new Error('Mail not accepted');
      } finally { transport.close(); }
      return receipt;
    },
    async inspect(token) {
      const row = await findToken(db, token);
      return { name: row.name, organization: row.organization, email: row.email, companyAddress: row.companyAddress || '' };
    },
    async verify(input) {
      const { origin } = configuration();
      const initial = await findToken(db, input?.token);
      const data = validateTrialProfile({ name: input.name, organization: input.organization, email: initial.email, companyAddress: input.companyAddress });
      const result = await db.$transaction(async tx => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`identity:${initial.email}`}))`;
        const row = await findToken(tx, input.token);
        if (row.status !== 'pending' || row.verifiedAt) throw fail('This request requires operator review. Contact info@autologx.com.');
        const user = await tx.user.findUnique({ where: { email: row.email } });
        const invite = await tx.dealerOnboardingInvite.findUnique({ where: { email: row.email } });
        const claimed = await tx.dealerAccessRequest.updateMany({ where: { id: row.id, status: 'pending', verifiedAt: null,
          verificationTokenHash: hash(input.token), verificationExpiresAt: { gt: now() } },
          data: { ...data, verificationTokenHash: null, verificationExpiresAt: null, verifiedAt: now(), status: user || invite ? 'review' : 'approved' } });
        if (claimed.count !== 1) throw fail('This request has already been processed or needs operator review. Contact info@autologx.com.');
        if (user || invite) return { existingAccount: true };
        const dealer = await tx.dealer.create({ data: { name: data.organization, email: row.email, companyAddress: data.companyAddress, accessPlan: 'trial', aiMode: 'Manual' } });
        await tx.aiConfig.create({ data: { dealerId: dealer.id, autoReply: false, autonomyLevel: 'Manual' } });
        const created = await tx.dealerOnboardingInvite.create({ data: { dealerId: dealer.id, email: row.email, name: data.name,
          role: 'manager', approvedBy: 'automatic:verified-email', expiresAt: new Date(+now() + 14 * 86400000), deliveryStatus: 'sending' } });
        return { invitationId: created.id };
      });
      if (result.existingAccount) return { outcome: 'existing', message: 'Your email is verified. An account or approval already exists. Sign in or use Forgot password. If access is still unavailable, contact info@autologx.com.' };
      let deliveryStatus = 'uncertain';
      let bridgeStatus;
      let failureCode = 'bridge_unreachable';
      try {
        const response = await request(`${origin}/.netlify/functions/autologx-invite`, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(20000),
          headers: { Authorization: `Bearer ${env.AUTOLOGX_INVITE_BRIDGE_SECRET}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ email: data.email }) });
        bridgeStatus = response.status;
        failureCode = 'bridge_invalid_response';
        const body = await response.json();
        if (response.ok && body.sent === true) deliveryStatus = 'sent';
        else if (body.definitelyNotSent === true) deliveryStatus = 'failed';
        const codes = ['bridge_not_configured', 'bridge_unauthorized', 'identity_not_configured', 'identity_rejected', 'identity_invalid_response', 'identity_unconfirmed'];
        failureCode = codes.includes(body.code) ? body.code : 'bridge_unconfirmed';
      } catch { /* Ambiguous deliveries require review, never blind retry. */ }
      if (deliveryStatus !== 'sent') logger.error('AutoLogX invitation delivery failed', { invitationId: result.invitationId, deliveryStatus, code: failureCode, ...(bridgeStatus ? { bridgeStatus } : {}) });
      await db.dealerOnboardingInvite.update({ where: { id: result.invitationId }, data: { deliveryStatus } });
      return deliveryStatus === 'sent'
        ? { outcome: 'invited', message: 'Email verified. Check your inbox for the invitation to create your password. Your 14-day trial starts when you first sign in.' }
        : { outcome: 'delivery-review', message: 'Email verified and your workspace is approved, but invitation delivery could not be confirmed. If you already set a password, sign in or use Forgot password. Otherwise contact info@autologx.com for an invitation.' };
    },
  };
}
