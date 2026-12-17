import { verifiedConnection } from './MetaClient.js';
import { validUserId } from './whatsappIdentity.js';
const fail = (message, status = 400) => Object.assign(new Error(message), { status });
export function createWhatsAppManualService({ db, withLock, send }) {
  const authorize = user => { if (!['manager', 'advisor'].includes(user.role)) throw fail('Manager or advisor access required', 403); };
  const find = async (user, id) => {
    const row = await db.conversation.findFirst({ where: { id, primaryChannel: 'whatsapp', guest: { dealerId: user.dealerId } }, include: { guest: true } });
    if (!row) throw fail('WhatsApp conversation not found', 404);
    return row;
  };
  return {
    async handling(user, id, input) {
      authorize(user);
      if (!input || !['human', 'automatic'].includes(input.mode) || Object.keys(input).some(key => key !== 'mode')) throw fail('Choose human or automatic handling');
      return withLock(`whatsapp:${user.dealerId}`, async assertOwned => {
        const row = await find(user, id);
        const lead = await db.salesLead.findUnique({ where: { dealerId_guestId: { dealerId: user.dealerId, guestId: row.guestId } } });
        if (input.mode === 'automatic' && lead?.facts?.optedOut) throw fail('This customer opted out. Automatic replies cannot be resumed.', 409);
        await assertOwned();
        return db.$transaction(async tx => {
          await tx.salesLead.updateMany({ where: { dealerId: user.dealerId, conversationId: id }, data: { handoffStatus: input.mode === 'human' ? 'claimed' : 'none' } });
          return tx.conversation.update({ where: { id }, data: { aiStatus: input.mode === 'human' ? 'human-takeover' : 'ai-handling', suggestedReply: '' }, select: { id: true, aiStatus: true } });
        });
      });
    },
    async reply(user, id, input) {
      authorize(user);
      if (!input || Object.keys(input).some(key => !['message', 'requestId'].includes(key)) || typeof input.message !== 'string' || !input.message.trim() || input.message.length > 4096 || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.requestId || '')) throw fail('A message of up to 4096 characters and a unique request ID are required');
      return withLock(`whatsapp:${user.dealerId}`, async assertOwned => {
        const row = await find(user, id);
        const text = input.message.trim();
        const receiptId = `manual:${user.dealerId}:${input.requestId}`;
        const draftId = `m-${receiptId}`;
        const previous = await db.whatsAppReceipt.findUnique({ where: { id: receiptId } });
        if (previous) {
          if (previous.replyText !== text || previous.replyMessageId !== draftId) throw fail('Request ID already used for a different message', 409);
          const saved = await db.message.findFirst({ where: { id: previous.providerMessageId ? `m-wa-${previous.providerMessageId}` : draftId, conversationId: id } });
          if (!saved) throw fail('Request ID belongs to another conversation', 409);
          if (previous.status === 'done') return { messageId: previous.providerMessageId, deliveryStatus: saved.deliveryStatus, duplicate: true };
          throw fail(previous.status === 'failed' ? 'Meta rejected this message. Edit it and send again.' : 'Delivery is unconfirmed. Check the conversation and WhatsApp before sending another copy.', 409);
        }
        const integration = await db.whatsAppIntegration.findFirst({ where: { dealerId: user.dealerId, targetType: { in: ['guest', 'both'] }, status: 'connected' } });
        if (!verifiedConnection(integration)) throw fail('Reconnect WhatsApp in Integrations before sending.', 409);
        const inbound = await db.message.findFirst({ where: { conversationId: id, channel: 'whatsapp', author: 'guest' }, orderBy: { at: 'desc' } });
        if (!inbound || !Number.isFinite(Date.parse(inbound.at)) || Date.now() - Date.parse(inbound.at) >= 86400000) throw fail('Ask the customer to send a new WhatsApp message first. Free-text replies require a message from them within the last 24 hours.', 409);
        let recipient = row.guest.phone;
        if (!recipient) { try { recipient = JSON.parse(row.guest.tags || '[]').find(value => /^\+\d{8,15}$/.test(value)); } catch {} }
        const byUserId = !/^\+?\d{8,15}$/.test(recipient || '');
        if (byUserId && (!validUserId(row.guest.whatsappUserId) || row.guest.whatsappWabaId !== integration.wabaId)) throw fail('Customer WhatsApp identity is unavailable for this account');
        if (byUserId) recipient = row.guest.whatsappUserId;
        await assertOwned();
        await db.$transaction(async tx => {
          await tx.conversation.update({ where: { id }, data: { aiStatus: 'human-takeover', suggestedReply: '' } });
          await tx.salesLead.updateMany({ where: { dealerId: user.dealerId, conversationId: id }, data: { handoffStatus: 'claimed' } });
          await tx.message.create({ data: { id: draftId, conversationId: id, author: 'staff', channel: 'whatsapp', body: text, at: new Date().toISOString(), staffName: user.name, deliveryStatus: 'pending' } });
          await tx.whatsAppReceipt.create({ data: { id: receiptId, dealerId: user.dealerId, phoneNumberId: integration.phoneNumberId, sender: recipient, status: 'sending', replyText: text, replyMessageId: draftId } });
        });
        let result;
        try { result = await send({ dealerId: user.dealerId, targetType: 'guest', ...(byUserId ? { recipientUserId: recipient, recipientWabaId: integration.wabaId } : { to: recipient }), text }); }
        catch { result = { success: false, uncertain: true, error: 'Provider response was interrupted' }; }
        if (!result.success) {
          await db.$transaction(async tx => {
            await tx.message.update({ where: { id: draftId }, data: { deliveryStatus: result.uncertain ? 'uncertain' : 'failed' } });
            await tx.whatsAppReceipt.update({ where: { id: receiptId }, data: { status: result.uncertain ? 'uncertain' : 'failed', lastError: result.error } });
          });
          throw fail(result.uncertain ? 'Delivery is unconfirmed. Check WhatsApp before sending another copy.' : result.error || 'Meta rejected the message', result.uncertain ? 409 : 422);
        }
        await db.$transaction(async tx => {
          await tx.message.update({ where: { id: draftId }, data: { id: `m-wa-${result.messageId}`, deliveryStatus: 'sent' } });
          await tx.whatsAppReceipt.update({ where: { id: receiptId }, data: { status: 'done', providerMessageId: result.messageId } });
          await tx.conversation.update({ where: { id }, data: { lastAt: new Date().toISOString() } });
        });
        return { messageId: result.messageId, deliveryStatus: 'sent' };
      });
    },
  };
}
