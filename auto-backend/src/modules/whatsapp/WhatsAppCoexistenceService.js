import { peerIdentity, resolvePeer, phoneIdentity } from './whatsappIdentity.js';
const messageText = message => message.text?.body || message.interactive?.button_reply?.title || message.button?.text || `[${message.type || 'unsupported'} message ? view in WhatsApp Business]`;

// These events are already signature-checked and routed to an exact WABA/phone by the caller.
export async function acceptCoexistence(service, integration, field, value, assertOwned) {
  const { db } = service;
  if (field === 'smb_message_echoes') {
    for (const message of value.message_echoes || []) {
      await assertOwned();
      if (!phoneIdentity(message.from) || phoneIdentity(message.from) !== phoneIdentity(integration.phoneNumber)) throw new Error('Business app echo sender mismatch');
      const contact = value.contacts?.find(c => (message.to && c.wa_id === message.to) || (message.to_user_id && c.user_id === message.to_user_id));
      const peer = await resolvePeer(db, integration, peerIdentity({ phone: message.to, userId: message.to_user_id || contact?.user_id, username: contact?.profile?.username }));
      await importMessage(service, integration, message, peer, true, false);
    }
  } else if (field === 'history') {
    for (const chunk of value.history || []) {
      await assertOwned();
      if (chunk.errors?.length) {
        await db.whatsAppIntegration.update({ where: { id: integration.id }, data: { historySyncStatus: chunk.errors.some(e => e.code === 2593109) ? 'not-shared' : 'needs-review', syncUpdatedAt: new Date() } });
        continue;
      }
      for (const thread of chunk.threads || []) for (const message of thread.messages || []) {
        await assertOwned();
        const identity = peerIdentity({ phone: thread.id || thread.context?.wa_id, userId: thread.context?.user_id, username: thread.context?.username });
        const sender = phoneIdentity(message.from);
        const outbound = Boolean(sender && sender === phoneIdentity(integration.phoneNumber));
        if (!outbound && !((sender && sender === identity.phone) || (message.from_user_id && message.from_user_id === identity.userId))) throw new Error('History sender mismatch');
        const peer = await resolvePeer(db, integration, identity);
        await importMessage(service, integration, message, peer, outbound, true);
      }
      // Meta defines progress as overall synchronization progress, not phase progress.
      const progress = chunk.metadata?.progress;
      if (Number.isInteger(progress) && progress >= 0 && progress <= 100) {
        await db.whatsAppIntegration.updateMany({ where: { id: integration.id, historySyncProgress: { lte: progress } }, data: {
          historySyncProgress: progress, historySyncStatus: progress === 100 ? 'complete' : 'receiving', syncUpdatedAt: new Date() } });
      } else {
        await db.whatsAppIntegration.updateMany({ where: { id: integration.id, historySyncStatus: { notIn: ['complete', 'not-shared'] } }, data: { historySyncStatus: 'received', syncUpdatedAt: new Date() } });
      }
    }
  } else if (field === 'smb_app_state_sync') {
    for (const item of value.state_sync || []) {
      await assertOwned();
      if (item.type !== 'contact' || !['add', 'update', 'remove'].includes(item.action)) continue;
      const peer = await resolvePeer(db, integration, peerIdentity({ phone: item.contact?.phone_number, userId: item.contact?.user_id, username: item.contact?.username }));
      const name = item.action === 'remove' ? 'WhatsApp guest' : (item.contact.full_name || item.contact.first_name || 'WhatsApp guest');
      // Contact metadata never grants staff membership or changes operational permissions.
      if (item.action === 'remove') {
        await db.guest.updateMany({ where: { id: peer.guestId, dealerId: integration.dealerId }, data: { name, whatsappUsername: null } });
      } else if (['add', 'update'].includes(item.action)) {
        await db.guest.upsert({ where: { id: peer.guestId }, create: { id: peer.guestId, dealerId: integration.dealerId, name, country: '', language: 'en', vip: false, previousStays: 0, tags: peer.tags, ...peer.guestData }, update: { name, ...peer.guestData } });
      } else continue;
      await db.waThread.updateMany({ where: { id: peer.threadId, dealerId: integration.dealerId, role: 'unverified' }, data: { contact: name } });
    }
    await db.whatsAppIntegration.update({ where: { id: integration.id }, data: { contactSyncStatus: 'received', syncUpdatedAt: new Date() } });
  }
}

async function importMessage(service, integration, message, peer, outbound, historical) {
  if (!message.id || !peer.key) throw new Error('Invalid Coexistence message');
  const timestamp = Number(message.timestamp) * 1000;
  if (!Number.isFinite(timestamp) || timestamp <= 0 || timestamp > 8640000000000000) throw new Error('Invalid Coexistence timestamp');
  const at = new Date(timestamp).toISOString(), text = messageText(message);
  const { db } = service, dealerId = integration.dealerId;
  const receiptId = `${integration.phoneNumberId}:${message.id}`;
  const staff = integration.targetType === 'guest' || !peer.phone ? null : await db.user.findFirst({ where: { dealerId, whatsapp: true, phone: { in: [peer.phone, `+${peer.phone}`] } } });
  const internal = integration.targetType === 'internal' || Boolean(staff);
  const { threadId, guestId, conversationId } = peer;
  await db.$transaction(async tx => {
    const receipt = await tx.whatsAppReceipt.findUnique({ where: { id: receiptId } });
    if (receipt?.status === 'done') return;
    if (internal) {
      await tx.waThread.upsert({ where: { id: threadId }, create: { id: threadId, dealerId, contact: staff?.name || peer.username || 'WhatsApp contact', phone: peer.phone || '', role: staff?.role || 'unverified', department: 'WhatsApp' }, update: {} });
      await tx.waMessage.upsert({ where: { id: `${outbound ? 'wa-out' : 'wa-in'}-${message.id}` }, create: { id: `${outbound ? 'wa-out' : 'wa-in'}-${message.id}`, dealerId, threadId, from: outbound ? 'autologx' : 'staff', body: text, at }, update: {} });
    } else {
      await tx.guest.upsert({ where: { id: guestId }, create: { id: guestId, dealerId, name: peer.username || 'WhatsApp guest', country: '', language: 'en', vip: false, previousStays: 0, tags: peer.tags, ...peer.guestData }, update: peer.guestData });
      await tx.conversation.upsert({ where: { id: conversationId }, create: { id: conversationId, guestId, stage: 'Enquiry', primaryChannel: 'whatsapp', aiStatus: 'human-takeover', sentiment: 'neutral', subject: 'WhatsApp conversation', summary: text.slice(0, 200), suggestedReply: '', unread: 0, lastAt: at, aiHandledCount: 0 }, update: {} });
      const existing = await tx.message.findUnique({ where: { id: `m-wa-${message.id}` } });
      if (!existing) {
        await tx.message.create({ data: { id: `m-wa-${message.id}`, conversationId, author: outbound ? 'staff' : 'guest', channel: 'whatsapp', body: text, at, ...(outbound ? { deliveryStatus: 'sent' } : {}) } });
        if (outbound && !historical) await tx.conversation.update({ where: { id: conversationId }, data: { aiStatus: 'human-takeover', suggestedReply: '' } });
      }
      // Late history cannot reorder a conversation above newer live messages.
      await tx.conversation.updateMany({ where: { id: conversationId, lastAt: { lt: at } }, data: { lastAt: at } });
    }
    await tx.whatsAppReceipt.upsert({ where: { id: receiptId }, create: { id: receiptId, dealerId, phoneNumberId: integration.phoneNumberId, sender: peer.phone || peer.userId, status: 'done' }, update: { status: 'done' } });
  });
  if (!historical && outbound) await db.whatsAppIntegration.update({ where: { id: integration.id }, data: { lastOutboundAt: new Date(timestamp) } });
  service.broadcast(dealerId, internal ? 'whatsapp:updated' : 'conversation:updated', { threadId, conversationId, channel: 'whatsapp' });
}
