import { createHash } from 'node:crypto';

export const validUserId = value => typeof value === 'string' && /^[A-Z]{2}\.[A-Za-z0-9]{1,128}$/.test(value);
export const phoneIdentity = value => {
  if (typeof value !== 'string' || !/^\+?[\d ()-]+$/.test(value)) return null;
  const phone = value.replace(/[+ ()-]/g, '');
  return /^\d{8,15}$/.test(phone) ? phone : null;
};
export function peerIdentity({ phone, userId, username } = {}) {
  const normalized = phoneIdentity(phone);
  if (userId != null && !validUserId(userId)) throw new Error('Invalid WhatsApp business-scoped user ID');
  if (!normalized && !userId) throw new Error('WhatsApp sender identity is missing');
  return { phone: normalized, userId: userId || null, username: typeof username === 'string' ? username.slice(0, 100) : null };
}

// Called only for signature-verified events, under the dealer's WhatsApp lock.
// IDs are opaque and scoped to the sending WABA. They never authorize staff access.
export async function resolvePeer(db, integration, peer) {
  const { dealerId, wabaId } = integration;
  const identities = [peer.phone && `phone:${peer.phone}`, peer.userId && `user:${peer.userId}`].filter(Boolean);
  const aliases = [];
  for (const identity of identities) aliases.push(await db.whatsAppIdentityAlias.findUnique({ where: { dealerId_wabaId_identity: { dealerId, wabaId, identity } } }));
  const keys = [...new Set(aliases.filter(Boolean).map(row => row.contactKey))];
  if (keys.length > 1) throw new Error('WhatsApp identity mapping conflict requires operator review');
  const contactKey = keys[0] || peer.phone || `bs-${wabaId}-${peer.userId}`;
  for (const identity of identities) {
    await db.whatsAppIdentityAlias.upsert({ where: { dealerId_wabaId_identity: { dealerId, wabaId, identity } },
      create: { id: createHash('sha256').update(JSON.stringify([dealerId, wabaId, identity])).digest('hex'), dealerId, wabaId, identity, contactKey }, update: {} });
  }
  return { ...peer, key: contactKey, guestId: `g-wa-${dealerId}-${contactKey}`, conversationId: `conv-wa-${dealerId}-${contactKey}`, threadId: `wa-${dealerId}-${contactKey}`,
    guestData: { ...(peer.phone ? { phone: peer.phone } : {}), ...(peer.userId ? { whatsappUserId: peer.userId, whatsappWabaId: wabaId } : {}), ...(peer.username ? { whatsappUsername: peer.username } : {}) },
    tags: JSON.stringify(['WhatsApp Contact', ...(peer.phone ? [`+${peer.phone}`] : [])]) };
}
