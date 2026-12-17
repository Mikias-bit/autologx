import { acceptCoexistence } from './WhatsAppCoexistenceService.js';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { verifiedConnection } from './MetaClient.js';
import { peerIdentity, resolvePeer } from './whatsappIdentity.js';
import { acceptAccountUpdate } from './whatsappLifecycle.js';
export function verifyMetaSignature(rawBody, signature, secret) {
  if (!secret || typeof signature !== 'string' || !/^sha256=[a-f0-9]{64}$/.test(signature) || (!Buffer.isBuffer(rawBody) && typeof rawBody !== 'string')) return false;
  const expected = createHmac('sha256', secret).update(rawBody).digest();
  return timingSafeEqual(expected, Buffer.from(signature.slice(7), 'hex'));
}
export class WhatsAppWebhookService {
  constructor({ db, withLock, automate, send, broadcast, handleOperations }) { Object.assign(this, { db, withLock, automate, send, broadcast, handleOperations }); }
  async accept(body) {
    if (body?.object !== 'whatsapp_business_account' || !Array.isArray(body.entry)) throw Object.assign(new Error('Invalid Meta payload'), { status: 400 });
    for (const entry of body.entry) for (const change of [...(entry.changes || [])].sort((a, b) => Number(b.field === 'smb_message_echoes') - Number(a.field === 'smb_message_echoes'))) {
      if (change.field === 'account_update') { await acceptAccountUpdate(this, entry, change.value || {}); continue; }
      if (!['messages', 'smb_message_echoes', 'history', 'smb_app_state_sync'].includes(change.field)) continue;
      const value = change.value || {};
      const phoneNumberId = value.metadata?.phone_number_id;
      if (!phoneNumberId) continue;
      const integration = await this.db.whatsAppIntegration.findFirst({ where: { phoneNumberId, wabaId: entry.id, status: 'connected' } });
      if (!verifiedConnection(integration)) continue;
      await this.withLock(`whatsapp:${integration.dealerId}`, async assertOwned => {
        if (change.field !== 'messages') {
          if (integration.onboardingMode === 'coexistence') await acceptCoexistence(this, integration, change.field, value, assertOwned);
          return;
        }
        for (const status of value.statuses || []) { await assertOwned(); await this.delivery(integration, status); }
        for (const message of value.messages || []) {
          await assertOwned();
          const contact = value.contacts?.find(c => (message.from && c.wa_id === message.from) || (message.from_user_id && c.user_id === message.from_user_id));
          await this.process(integration, message, contact?.profile?.name || contact?.profile?.username || 'WhatsApp guest', assertOwned, contact);
        }
      });
    }
  }
  async delivery(integration, event) {
    if (!['sent', 'delivered', 'read', 'failed'].includes(event.status) || !event.id) return;
    const message = await this.db.message.findFirst({ where: { id: `m-wa-${event.id}`, conversation: { guest: { dealerId: integration.dealerId } } } });
    const ranks = { failed: 0, sent: 1, delivered: 2, read: 3 };
    if (message && (event.status === 'failed' ? !['delivered', 'read'].includes(message.deliveryStatus) : !(ranks[message.deliveryStatus] > ranks[event.status]))) {
      await this.db.message.update({ where: { id: message.id }, data: { deliveryStatus: event.status } });
    }
    await this.db.whatsAppIntegration.update({ where: { id: integration.id }, data: { lastDeliveryStatus: event.status } });
    this.broadcast(integration.dealerId, 'conversation:updated', { conversationId: message?.conversationId, channel: 'whatsapp', deliveryStatus: event.status });
  }
  async process(integration, message, name, assertOwned, contact) {
    if (!message.id) throw new Error('Invalid Meta message');
    const identity = peerIdentity({ phone: message.from, userId: message.from_user_id || contact?.user_id, username: contact?.profile?.username });
    if (identity.phone && this.handleOperations && await this.handleOperations(integration, message)) return;
    const peer = await resolvePeer(this.db, integration, identity);
    const id = `${integration.phoneNumberId}:${message.id}`;
    let receipt = await this.db.whatsAppReceipt.upsert({ where: { id }, create: { id, dealerId: integration.dealerId, phoneNumberId: integration.phoneNumberId, sender: peer.phone || peer.userId }, update: {} });
    if (['done', 'uncertain'].includes(receipt.status)) return;
    if (receipt.status === 'sending') {
      await this.db.whatsAppReceipt.update({ where: { id }, data: { status: 'uncertain', lastError: 'A previous send may have completed. Check delivery before retrying.' } });
      return;
    }
    const text = message.text?.body || message.interactive?.button_reply?.title || message.interactive?.list_reply?.title || message.button?.text || `[${message.type || 'unsupported'} message received]`;
    const dealerId = integration.dealerId;
    const at = new Date(Number(message.timestamp) * 1000 || Date.now()).toISOString();
    await this.db.whatsAppIntegration.update({ where: { id: integration.id }, data: { lastInboundAt: new Date() } });
    const staff = integration.targetType === 'guest' || !peer.phone ? null : await this.db.user.findFirst({ where: { dealerId, whatsapp: true, phone: { in: [peer.phone, `+${peer.phone}`] } } });
    if (integration.targetType === 'internal' || staff) {
      const threadId = peer.threadId;
      await this.db.waThread.upsert({ where: { id: threadId }, create: { id: threadId, dealerId, contact: staff?.name || name, phone: peer.phone || '',
        role: staff?.role || 'unverified', department: ({ housekeeping: 'Housekeeping', maintenance: 'Maintenance', 'front-office': 'Front Office', manager: 'Front Office' })[staff?.role] || 'Unverified sender' }, update: {} });
      await this.db.waMessage.upsert({ where: { id: `wa-in-${message.id}` }, create: { id: `wa-in-${message.id}`, dealerId, threadId, from: 'staff', body: text, at }, update: {} });
      await this.db.whatsAppReceipt.update({ where: { id }, data: { status: 'done' } });
      // Receiving a message does not authorize room/task mutations by an unknown sender.
      this.broadcast(dealerId, 'whatsapp:updated', { threadId });
      return;
    }
    const guestId = peer.guestId;
    const convId = peer.conversationId;
    // Never infer reservations, occupied rooms, or operational actions from an unverified sender.
    await this.db.guest.upsert({ where: { id: guestId }, create: { id: guestId, dealerId, name, country: '', language: 'en', vip: false, previousStays: 0, tags: peer.tags, ...peer.guestData }, update: peer.guestData });
    let conversation = await this.db.conversation.upsert({ where: { id: convId }, create: { id: convId, guestId, stage: 'Enquiry', primaryChannel: 'whatsapp', aiStatus: integration.targetType === 'internal' || integration.onboardingMode === 'coexistence' ? 'human-takeover' : 'ai-handling', sentiment: 'neutral', subject: `WhatsApp: ${name}`, summary: text.slice(0, 200), suggestedReply: '', unread: 0, lastAt: at, aiHandledCount: 0 }, update: {} });
    const inboundId = `m-wa-${message.id}`;
    const exists = await this.db.message.findUnique({ where: { id: inboundId } });
    if (!exists) {
      await this.db.$transaction([
        this.db.message.create({ data: { id: inboundId, conversationId: convId, author: 'guest', channel: 'whatsapp', body: text, at } }),
        this.db.conversation.update({ where: { id: convId }, data: { unread: { increment: 1 }, lastAt: at } }),
      ]);
    }
    if (receipt.status === 'pending') {
      const dealer = await this.db.dealer.findUnique({ where: { id: dealerId } });
      const aiConfig = await this.db.aiConfig.findUnique({ where: { dealerId } });
      const canAutomate = integration.targetType !== 'internal' && conversation.aiStatus === 'ai-handling' && dealer?.aiMode === 'Autonomous' && aiConfig?.autoReply !== false && message.type === 'text';
      let result = null;
      if (canAutomate && !result) {
        // A retry after an interrupted AI call must not run side effects a second time.
        await this.db.whatsAppReceipt.update({ where: { id }, data: { status: 'processing' } });
        result = await this.automate({ messageText: text, conversationId: convId, dealerId, channel: 'whatsapp', deferEmailDelivery: true });
      }
      await assertOwned();
      const reply = result?.replyText && !result.requiresApproval && !result.escalation ? result.replyText : null;
      receipt = await this.db.whatsAppReceipt.update({ where: { id }, data: { status: reply ? 'ready' : 'done', replyText: reply, replyMessageId: result?.message?.id || null } });
      await this.db.conversation.update({ where: { id: convId }, data: { suggestedReply: result?.replyText || '', ...(result?.aiStatus ? { aiStatus: result.aiStatus } : {}) } });
    } else if (receipt.status === 'processing') {
      await this.db.whatsAppReceipt.update({ where: { id }, data: { status: 'uncertain', lastError: 'AI processing interrupted; review conversation before replying' } });
      await this.db.conversation.update({ where: { id: convId }, data: { aiStatus: 'human-takeover' } });
      return;
    }
    if (receipt.status === 'ready') {
      if (conversation.aiStatus !== 'ai-handling') {
        await this.db.whatsAppReceipt.update({ where: { id }, data: { status: 'done', replyText: null, lastError: 'Reply cancelled after human takeover' } });
        return;
      }
      await assertOwned();
      await this.db.whatsAppReceipt.update({ where: { id }, data: { status: 'sending' } });
      const result = await this.send({ dealerId, targetType: integration.targetType === 'internal' ? 'internal' : 'guest', ...(peer.phone ? { to: peer.phone } : { recipientUserId: peer.userId, recipientWabaId: integration.wabaId }), text: receipt.replyText });
      if (!result.success) {
        await this.db.whatsAppReceipt.update({ where: { id }, data: { status: result.uncertain ? 'uncertain' : 'ready', lastError: result.error } });
        if (receipt.replyMessageId) await this.db.message.update({ where: { id: receipt.replyMessageId }, data: { deliveryStatus: result.uncertain ? 'uncertain' : 'failed' } });
        if (!result.uncertain) throw new Error('WhatsApp send failed; retry required');
      } else {
        if (receipt.replyMessageId) {
          const deliveredId = `m-wa-${result.messageId}`;
          await this.db.message.update({ where: { id: receipt.replyMessageId }, data: { id: deliveredId, deliveryStatus: 'sent' } });
        }
        await this.db.whatsAppReceipt.update({ where: { id }, data: { status: 'done', providerMessageId: result.messageId, lastError: null } });
      }
    }
    this.broadcast(dealerId, 'conversation:updated', { conversationId: convId, guestId, channel: 'whatsapp', lastMessage: text.slice(0, 120) });
  }
}
