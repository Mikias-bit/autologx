import { phoneIdentity } from './whatsappIdentity.js';

const disconnected = new Set(['ACCOUNT_DELETED', 'ACCOUNT_OFFBOARDED', 'PARTNER_REMOVED', 'PARTNER_APP_UNINSTALLED']);
const review = new Set(['ACCOUNT_RECONNECTED', 'ACCOUNT_RESTRICTION', 'DISABLED_UPDATE']);
export async function acceptAccountUpdate(service, entry, value) {
  if (!disconnected.has(value.event) && !review.has(value.event)) return;
  const appId = process.env.META_APP_ID || process.env.WHATSAPP_APP_ID;
  if (value.event === 'PARTNER_APP_UNINSTALLED' && (!appId || String(value.waba_info?.partner_app_id) !== appId)) return;
  const wabaId = value.waba_info?.waba_id || entry.id;
  if (typeof wabaId !== 'string' || !/^\d+$/.test(wabaId)) return;
  const at = new Date(Number(entry.time) * 1000);
  if (!Number.isFinite(+at) || +at <= 0) return;
  const phone = value.phone_number == null ? null : phoneIdentity(value.phone_number);
  if (value.phone_number != null && !phone) return;
  const rows = await service.db.whatsAppIntegration.findMany({ where: { wabaId, ...(phone ? { phoneNumber: phone } : {}) } });
  for (const row of rows) await service.withLock(`whatsapp:${row.dealerId}`, async assertOwned => {
    await assertOwned();
    const changed = await service.db.whatsAppIntegration.updateMany({ where: { id: row.id, wabaId,
      AND: [{ OR: [{ accountEventAt: null }, { accountEventAt: { lt: at } }] }, { OR: [{ verifiedAt: null }, { verifiedAt: { lte: at } }] }] },
      data: { status: disconnected.has(value.event) ? 'disconnected' : 'needs-review', verifiedAt: null,
        accountEvent: value.event, accountEventAt: at, lastError: 'Meta changed this account’s access. Reconnect WhatsApp to verify authorization.' } });
    if (changed.count) service.broadcast(row.dealerId, 'whatsapp:updated', { integrationId: row.id });
  });
}
