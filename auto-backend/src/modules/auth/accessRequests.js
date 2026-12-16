import nodemailer from 'nodemailer';

const fail = message => Object.assign(new Error(message), { status: 400 });
export function validateAccessRequest(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).some(key => !['name', 'organization', 'email', 'companyAddress'].includes(key))) throw fail('Enter only your name, organization and email address.');
  for (const [key, max] of [['name', 120], ['organization', 200], ['email', 254]]) {
    if (typeof input[key] !== 'string' || !input[key].trim() || input[key].length > max || /[\u0000-\u001f\u007f]/.test(input[key])) throw fail('Enter a valid name, organization and email address.');
  }
  const email = input.email.trim().toLowerCase();
  if (!/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(email)) throw fail('Enter a valid email address.');
  if (input.companyAddress !== undefined && (typeof input.companyAddress !== 'string' || input.companyAddress.length > 500 || /[\u0000-\u001f\u007f]/.test(input.companyAddress))) throw fail('Enter a valid company address.');
  return { name: input.name.trim(), organization: input.organization.trim(), email, ...(input.companyAddress !== undefined ? { companyAddress: input.companyAddress.trim() || null } : {}) };
}

export function createAccessNotifications({ db, env = process.env, createTransport = nodemailer.createTransport }) {
  return {
    async notify(id) {
      if (!env.ACCESS_SMTP_HOST || !env.ACCESS_SMTP_USER || !env.ACCESS_SMTP_PASSWORD || !env.ACCESS_REQUEST_NOTIFY_TO) return { status: 'pending' };
      const port = Number(env.ACCESS_SMTP_PORT || 465);
      if (![465, 587].includes(port)) throw new Error('Use SMTP TLS port 465 or 587');
      const row = await db.dealerAccessRequest.findUnique({ where: { id } });
      if (!row || row.status !== 'pending') return { status: 'skipped' };
      const transport = createTransport({ host: env.ACCESS_SMTP_HOST, port, secure: port === 465, requireTLS: true,
        auth: { user: env.ACCESS_SMTP_USER, pass: env.ACCESS_SMTP_PASSWORD }, connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000 });
      let claimed;
      try {
        claimed = await db.dealerAccessRequest.updateMany({ where: { id, status: 'pending', notificationStatus: 'pending' },
          data: { notificationStatus: 'sending', notificationAttemptAt: new Date() } });
        if (claimed.count !== 1) return { status: 'already_recorded' };
        let status;
        try {
          const result = await transport.sendMail({ from: env.ACCESS_SMTP_FROM || env.ACCESS_SMTP_USER,
            to: env.ACCESS_REQUEST_NOTIFY_TO, subject: 'AutoLogX: new access request',
            text: ['A new organization has requested AutoLogX access.', '', `Name: ${row.name}`, `Organization: ${row.organization}`, `Email: ${row.email}`,
              '', `Request ID: ${row.id}`, 'No access has been granted. Review this request using the AutoLogX operator access-management workflow, then send an invitation after approval.'].join('\n') });
          status = result.accepted?.length ? 'sent' : 'failed';
        } catch (error) { status = ['EAUTH', 'ECONNECTION', 'EDNS', 'ETLS'].includes(error.code) ? 'failed' : 'uncertain'; }
        await db.dealerAccessRequest.update({ where: { id }, data: { notificationStatus: status } });
        return { status };
      } finally { transport.close(); }
    }
  };
}

export function createAccessRequests({ db, notifications = createAccessNotifications({ db }) }) {
  return {
    async submit(input) {
      const data = validateAccessRequest(input);
      // Repeated submissions never replace a request's identity or review status.
      const row = await db.dealerAccessRequest.upsert({ where: { email: data.email }, create: data, update: {} });
      try { await notifications.notify(row.id); }
      catch { console.warn('AutoLogX access notification needs operator review'); }
      // Never reveal whether this email already has an account or approval.
      return { received: true };
    }
  };
}
