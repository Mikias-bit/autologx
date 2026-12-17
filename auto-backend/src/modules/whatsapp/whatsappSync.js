import { verifiedConnection } from './MetaClient.js';
export function syncSummary(row, now = new Date()) {
  if (!row || row.onboardingMode !== 'coexistence') return null;
  const expiresAt = row.syncStartedAt ? new Date(+new Date(row.syncStartedAt) + 86400000) : null;
  const eligible = verifiedConnection(row) && expiresAt && expiresAt > now;
  return { contacts: row.contactSyncStatus || 'not-started', history: row.historySyncStatus || 'not-started',
    historyProgress: row.historySyncProgress || 0, contactRequestId: row.contactSyncRequestId || null, historyRequestId: row.historySyncRequestId || null,
    updatedAt: row.syncUpdatedAt || null, expiresAt, error: [row.contactSyncStatus, row.historySyncStatus].some(state => ['failed', 'needs-review'].includes(state)) || !eligible ? row.syncError || null : null,
    canResume: Boolean(eligible && [row.contactSyncStatus, row.historySyncStatus].some(state => state == null || state === 'failed')),
    needsReview: [row.contactSyncStatus, row.historySyncStatus].some(state => ['needs-review', 'requesting'].includes(state)),
  };
}
