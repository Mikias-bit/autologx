import { encryptToken, decryptToken } from '../../utils/tokenCrypto.js';
import { validMetaId, verifiedConnection } from './MetaClient.js';
import { syncSummary } from './whatsappSync.js';

export class WhatsAppConnectionService {
  constructor({ db, request, env = process.env }) { Object.assign(this, { db, request, env }); }
  async verify({ wabaId, phoneNumberId, accessToken, pin, register = false, onboardingMode = 'standard' }) {
    if (!validMetaId(wabaId) || !validMetaId(phoneNumberId) || !accessToken) throw new Error('A real WABA ID, Phone Number ID, and access token are required');
    const appId = this.env.META_APP_ID || this.env.WHATSAPP_APP_ID;
    const secret = (this.env.META_APP_SECRET || this.env.WHATSAPP_APP_SECRET || '').trim();
    if (!appId || !secret || !(this.env.META_WEBHOOK_VERIFY_TOKEN || this.env.VERIFY_TOKEN)) throw new Error('Configure Meta app credentials and webhook verification token on the server');
    const debug = await this.request('debug_token', `${appId}|${secret}`, { query: { input_token: accessToken } });
    const info = debug.data;
    if (!info?.is_valid || String(info.app_id) !== appId || (info.expires_at && info.expires_at * 1000 <= Date.now()) ||
        !['whatsapp_business_management', 'whatsapp_business_messaging'].every(scope => info.scopes?.includes(scope))) throw new Error('Token is expired, belongs to another app, or lacks WhatsApp permissions');
    let after;
    let found;
    for (let page = 0; page < 100; page++) {
      const phones = await this.request(`${wabaId}/phone_numbers`, accessToken, { query: { fields: 'id,display_phone_number,verified_name,quality_rating,status', limit: '100', ...(after ? { after } : {}) } });
      found = phones.data?.find(phone => phone.id === phoneNumberId);
      if (found || !phones.paging?.next) break;
      after = phones.paging?.cursors?.after;
      if (!after) throw new Error('Cannot verify all WABA phone numbers');
    }
    if (!found?.display_phone_number) throw new Error('Phone number does not belong to the authorized WhatsApp Business Account');
    const details = await this.request(phoneNumberId, accessToken, { query: { fields: 'is_on_biz_app,platform_type' } });
    const coexistence = details.is_on_biz_app === true && details.platform_type === 'CLOUD_API';
    if (onboardingMode === 'coexistence' && !coexistence) throw new Error('Meta has not enabled Business app Coexistence for this number. Complete the Business app signup flow.');
    if (!coexistence && found.status !== 'CONNECTED') {
      if (!register || !/^\d{6}$/.test(pin || '')) throw new Error('Phone is not registered for Cloud API. Supply its six-digit registration PIN to finish setup.');
      const registered = await this.request(`${phoneNumberId}/register`, accessToken, { method: 'POST', body: { messaging_product: 'whatsapp', pin } });
      if (registered.success !== true) throw new Error('Meta did not confirm phone registration');
    }
    return { phone: found, onboardingMode: coexistence ? 'coexistence' : 'standard', expiresAt: info.expires_at ? new Date(info.expires_at * 1000) : null };
  }
  async connect({ dealerId, targetType = 'guest', code, accessToken, wabaId, phoneNumberId, pin, onboardingMode = 'standard' }) {
    if (!dealerId || !['guest', 'internal', 'both'].includes(targetType) || !validMetaId(wabaId) || !['standard', 'coexistence'].includes(onboardingMode) || (!validMetaId(phoneNumberId) && !(code && onboardingMode === 'coexistence' && !phoneNumberId))) throw new Error('Valid dealer, purpose, WABA ID and Phone Number ID are required');
    const owner = phoneNumberId ? await this.db.whatsAppIntegration.findFirst({ where: { phoneNumberId } }) : null;
    if (owner && (owner.dealerId !== dealerId || owner.targetType !== targetType)) throw new Error('This phone is already assigned to another connection');
    if (code) {
      if (!(this.env.META_APP_ID || this.env.WHATSAPP_APP_ID) || !(this.env.META_APP_SECRET || this.env.WHATSAPP_APP_SECRET)) throw new Error('Configure Meta app credentials on the server');
      const token = await this.request('oauth/access_token', null, { query: { client_id: this.env.META_APP_ID || this.env.WHATSAPP_APP_ID,
        client_secret: (this.env.META_APP_SECRET || this.env.WHATSAPP_APP_SECRET || '').trim(), code } });
      accessToken = token.access_token;
    }
    if (!phoneNumberId && onboardingMode === 'coexistence') {
      const phones = []; let after;
      for (let page = 0; page < 100; page++) {
        const result = await this.request(`${wabaId}/phone_numbers`, accessToken, { query: { fields: 'id,is_on_biz_app,platform_type', limit: '100', ...(after ? { after } : {}) } });
        phones.push(...(result.data || []).filter(p => p.is_on_biz_app === true && p.platform_type === 'CLOUD_API'));
        if (!result.paging?.next) break;
        after = result.paging?.cursors?.after;
        if (!after || page === 99) throw new Error('Cannot resolve the complete Business app phone list');
      }
      if (phones.length !== 1) throw new Error('Meta returned no unique Coexistence number. Use existing API credentials with the intended Phone Number ID.');
      phoneNumberId = phones[0].id;
    }
    const { phone, expiresAt, onboardingMode: verifiedMode } = await this.verify({ wabaId, phoneNumberId, accessToken, pin, register: true, onboardingMode });
    const resolvedOwner = await this.db.whatsAppIntegration.findFirst({ where: { phoneNumberId } });
    if (resolvedOwner && (resolvedOwner.dealerId !== dealerId || resolvedOwner.targetType !== targetType)) throw new Error('This phone is already assigned to another connection');
    if (verifiedMode === 'coexistence') {
      const appId = this.env.META_APP_ID || this.env.WHATSAPP_APP_ID;
      const secret = (this.env.META_APP_SECRET || this.env.WHATSAPP_APP_SECRET || '').trim();
      const subscriptions = await this.request(`${appId}/subscriptions`, `${appId}|${secret}`);
      const fields = subscriptions.data?.find(s => s.object === 'whatsapp_business_account' && s.active)?.fields?.map(f => f.name) || [];
      if (!['messages', 'account_update', 'smb_message_echoes', 'history', 'smb_app_state_sync'].every(f => fields.includes(f))) throw new Error('Enable messages, account_update, smb_message_echoes, history and smb_app_state_sync in the Meta app webhook subscriptions before connecting Coexistence.');
    }
    const subscription = await this.request(`${wabaId}/subscribed_apps`, accessToken, { method: 'POST' });
    if (subscription.success !== true) throw new Error('Meta did not confirm webhook subscription');
    // Unique phone ID plus a transaction prevents assignment to a second dealer.
    const saved = await this.db.$transaction(async tx => {
      const assigned = await tx.whatsAppIntegration.findFirst({ where: { phoneNumberId } });
      if (assigned && (assigned.dealerId !== dealerId || assigned.targetType !== targetType)) throw new Error('This phone is already assigned. Disconnect it before changing its purpose or dealer.');
      const conflicts = await tx.whatsAppIntegration.findMany({ where: { dealerId, targetType: { in: targetType === 'both' ? ['guest', 'internal'] : ['both'] } } });
      if (conflicts.some(verifiedConnection)) throw new Error('Disconnect the overlapping WhatsApp connection before changing its purpose');
      const keepSync = resolvedOwner?.phoneNumberId === phoneNumberId && resolvedOwner?.onboardingMode === verifiedMode &&
        !(code && resolvedOwner.status === 'disconnected' && ['ACCOUNT_OFFBOARDED', 'PARTNER_REMOVED', 'PARTNER_APP_UNINSTALLED'].includes(resolvedOwner.accountEvent));
      const integration = await tx.whatsAppIntegration.upsert({ where: { dealerId_targetType: { dealerId, targetType } },
        create: { dealerId, targetType, onboardingMode: verifiedMode, syncStartedAt: verifiedMode === 'coexistence' ? new Date() : null, phoneNumber: phone.display_phone_number.replace(/\D/g, ''), phoneNumberId, wabaId, accessToken: encryptToken(accessToken), status: 'connected', verifiedAt: new Date(), tokenExpiresAt: expiresAt, displayPhoneNumber: phone.display_phone_number },
        update: { ...(keepSync ? {} : { historySyncStatus: null, contactSyncStatus: null, syncError: null, syncStartedAt: verifiedMode === 'coexistence' ? new Date() : null, historySyncRequestId: null, contactSyncRequestId: null, historySyncProgress: 0, syncUpdatedAt: null }), onboardingMode: verifiedMode, phoneNumber: phone.display_phone_number.replace(/\D/g, ''), phoneNumberId, wabaId, accessToken: encryptToken(accessToken), status: 'connected', verifiedAt: new Date(), tokenExpiresAt: expiresAt, displayPhoneNumber: phone.display_phone_number, lastError: null } });
      const dealer = await tx.dealer.findUnique({ where: { id: dealerId } });
      let steps; try { steps = JSON.parse(dealer.onboardingSteps || '[]'); } catch { steps = []; }
      const completed = targetType === 'both' ? ['wa-guest', 'wa-internal'] : [`wa-${targetType}`];
      await tx.dealer.update({ where: { id: dealerId }, data: { onboardingSteps: JSON.stringify([...new Set([...steps, ...completed])]), ...(targetType !== 'internal' ? { whatsappNumber: phone.display_phone_number } : {}) } });
      return integration;
    });
    if (verifiedMode === 'coexistence') await this.startSync(saved);
    return saved;
  }
  async startSync(row) {
    const scope = { id: row.id, phoneNumberId: row.phoneNumberId, wabaId: row.wabaId, syncStartedAt: row.syncStartedAt };
    if (!row.syncStartedAt || Date.now() >= +new Date(row.syncStartedAt) + 86400000) {
      await this.db.whatsAppIntegration.updateMany({ where: scope, data: { syncError: 'The sync window is expired or unknown. Contact support before offboarding and repeating Meta signup.' } });
      return;
    }
    // Claim before sending: one-time sync requests must not be blindly repeated after timeouts.
    for (const [type, field] of [['smb_app_state_sync', 'contactSyncStatus'], ['history', 'historySyncStatus']]) {
      const requestField = type === 'history' ? 'historySyncRequestId' : 'contactSyncRequestId';
      const claimed = await this.db.whatsAppIntegration.updateMany({ where: { ...scope, status: 'connected', OR: [{ [field]: null }, { [field]: 'failed' }] }, data: { [field]: 'requesting', syncUpdatedAt: new Date() } });
      if (!claimed.count) continue;
      try {
        const result = await this.request(`${row.phoneNumberId}/smb_app_data`, decryptToken(row.accessToken), { method: 'POST', body: { messaging_product: 'whatsapp', sync_type: type } });
        if (!result.request_id) throw new Error('Meta did not return a sync request ID; review sync before reconnecting');
        // The webhook may arrive before this response. Preserve its newer status.
        await this.db.whatsAppIntegration.updateMany({ where: scope, data: { [requestField]: String(result.request_id), syncUpdatedAt: new Date() } });
        await this.db.whatsAppIntegration.updateMany({ where: { ...scope, [field]: 'requesting' }, data: { [field]: 'requested' } });
      } catch (err) {
        await this.db.whatsAppIntegration.updateMany({ where: { ...scope, [field]: 'requesting' }, data: { [field]: err.uncertain === false ? 'failed' : 'needs-review', syncUpdatedAt: new Date(), syncError: `${type}: ${err.message}` } });
      }
    }
  }
  async resumeSync(dealerId, id) {
    const row = await this.db.whatsAppIntegration.findFirst({ where: { id, dealerId } });
    if (!row) throw Object.assign(new Error('WhatsApp connection not found'), { status: 404 });
    if (!syncSummary(row)?.canResume) throw Object.assign(new Error('This sync cannot be safely retried. Refresh its status or contact support with the sync references.'), { status: 409 });
    await this.startSync(row);
    return { sync: syncSummary(await this.db.whatsAppIntegration.findFirst({ where: { id, dealerId } })) };
  }
  async status(dealerId) {
    const rows = await this.db.whatsAppIntegration.findMany({ where: { dealerId } });
    return Promise.all(rows.map(async row => {
      let connected = verifiedConnection(row);
      let quality = 'Unknown';
      let error = connected ? null : 'Reconnect to verify this WhatsApp account';
      if (connected) {
        try {
          const token = decryptToken(row.accessToken);
          const result = await this.verify({ ...row, accessToken: token });
          const apps = await this.request(`${row.wabaId}/subscribed_apps`, token);
          const appId = this.env.META_APP_ID || this.env.WHATSAPP_APP_ID;
          if (!apps.data?.some(app => String(app.whatsapp_business_api_data?.id || app.id) === appId)) throw new Error('Webhook app subscription missing; reconnect WhatsApp');
          quality = result.phone.quality_rating || 'Unknown';
        } catch (err) { connected = false; error = err.message; }
      }
      return { id: row.id, dealerId, targetType: row.targetType, connected, status: connected ? 'connected' : 'unverified', number: row.displayPhoneNumber || row.phoneNumber,
        displayPhoneNumber: row.displayPhoneNumber, phoneNumberId: row.phoneNumberId, wabaId: row.wabaId, waba: row.wabaId, quality, templates: 0,
        onboardingMode: row.onboardingMode, sync: syncSummary(row), accountEvent: row.accountEvent, historySyncStatus: row.historySyncStatus, contactSyncStatus: row.contactSyncStatus, syncError: row.syncError, verifiedAt: row.verifiedAt, lastInboundAt: row.lastInboundAt, lastOutboundAt: row.lastOutboundAt, lastDeliveryStatus: row.lastDeliveryStatus, lastError: error || row.lastError };
    }));
  }
}
