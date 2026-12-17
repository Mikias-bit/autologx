import { verifiedConnection } from './MetaClient.js';

function contactPhone(guest) {
  if (guest.phone) return guest.phone;
  // Older webhook records stored the sender number in tags, rather than phone.
  try { return JSON.parse(guest.tags || '[]').find(tag => /^\+\d{8,15}$/.test(tag)) || ''; }
  catch { return ''; }
}

export function createWhatsAppInbox(db) {
  const scope = dealerId => ({ primaryChannel: 'whatsapp', guest: { dealerId } });
  const summary = row => ({
    id: row.id, name: row.guest.name, phone: contactPhone(row.guest), username: row.guest.whatsappUsername || null,
    aiStatus: row.aiStatus, lastAt: row.lastAt,
    preview: row.messages?.[0]?.body || row.summary,
  });
  return {
    async list(dealerId) {
      const [dealer, integrations, conversations] = await Promise.all([
        db.dealer.findUnique({ where: { id: dealerId }, select: { name: true } }),
        db.whatsAppIntegration.findMany({ where: { dealerId, targetType: { in: ['guest', 'both'] } } }),
        db.conversation.findMany({ where: scope(dealerId), orderBy: [{ lastAt: 'desc' }, { id: 'asc' }], take: 100,
          include: { guest: true, messages: { where: { channel: 'whatsapp' }, orderBy: [{ at: 'desc' }, { id: 'desc' }], take: 1 } } }),
      ]);
      return {
        dealerName: dealer?.name || '',
        connections: integrations.map(row => ({
          id: row.id, number: row.displayPhoneNumber || row.phoneNumber,
          phoneNumberId: row.phoneNumberId, connected: verifiedConnection(row),
          lastInboundAt: row.lastInboundAt, lastOutboundAt: row.lastOutboundAt,
        })),
        conversations: conversations.map(summary), limit: 100,
      };
    },
    async detail(dealerId, id) {
      const row = await db.conversation.findFirst({ where: { ...scope(dealerId), id },
        include: { guest: true, messages: { where: { channel: 'whatsapp' }, orderBy: [{ at: 'desc' }, { id: 'desc' }], take: 200 } } });
      if (!row) throw Object.assign(new Error('Conversation not found'), { status: 404 });
      return { ...summary(row), messages: [...row.messages].reverse().map(message => ({
        id: message.id, author: message.author, body: message.body, at: message.at,
        deliveryStatus: message.deliveryStatus, staffName: message.staffName,
      })), limit: 200 };
    },
  };
}
