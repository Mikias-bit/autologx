import { trialStatus } from '../auth/trialAccess.js';
import { syncSummary } from '../whatsapp/whatsappSync.js';
import { verifiedConnection } from '../whatsapp/MetaClient.js';
import { emailConnectionState } from '../onboarding/onboardingService.js';
import { describeDms, DMS_OPTIONS } from '../onboarding/dmsCatalog.js';

const contactSelect = { id: true, name: true, email: true, phone: true, tags: true, whatsappUsername: true };
const messageSelect = { id: true, author: true, channel: true, body: true, at: true, deliveryStatus: true, staffName: true };
function contact(row) {
  if (!row) return null;
  let phone = row.phone || '';
  if (!phone) { try { phone = JSON.parse(row.tags || '[]').find(value => /^\+\d{8,15}$/.test(value)) || ''; } catch {} }
  return { id: row.id, name: row.name, email: row.email, phone, whatsappUsername: row.whatsappUsername || null };
}
const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const requireManager = user => { if (user.role !== 'manager') throw fail('Manager access required', 403); };

export function createWorkspaceService(db, env = process.env) {
  return {
    async read(user) {
      const dealerId = user.dealerId;
      const dealer = await db.dealer.findUnique({ where: { id: dealerId }, select: { id: true, name: true, email: true, aiMode: true, accessPlan: true, trialStartedAt: true, trialEndsAt: true, trialMessageLimit: true, trialMessagesUsed: true } });
      if (!dealer) throw fail('Workspace not found', 404);
      const scope = { guest: { dealerId } };
      const [profile, team, conversations, leads, appointmentRequests, leadCount, qualifiedCount, requestCount, channelCounts, messageCounts, ai, email, whatsapp, dms] = await Promise.all([
        db.user.findUnique({ where: { id: user.id }, select: { id: true, name: true, email: true, role: true } }),
        user.role === 'manager' ? db.user.findMany({ where: { dealerId }, select: { id: true, name: true, email: true, role: true }, orderBy: { name: 'asc' }, take: 100 }) : [],
        db.conversation.findMany({ where: scope, orderBy: [{ lastAt: 'desc' }, { id: 'asc' }], take: 100,
          select: { id: true, subject: true, primaryChannel: true, aiStatus: true, lastAt: true, summary: true, guest: { select: contactSelect },
            messages: { orderBy: [{ at: 'desc' }, { id: 'desc' }], take: 1, select: messageSelect } } }),
        db.salesLead.findMany({ where: { dealerId }, orderBy: { updatedAt: 'desc' }, take: 100 }),
        db.salesLead.findMany({ where: { dealerId, appointmentStatus: 'requested_not_booked' }, orderBy: { updatedAt: 'desc' }, take: 100 }),
        db.salesLead.count({ where: { dealerId } }),
        db.salesLead.count({ where: { dealerId, scoring: { path: ['qualified'], equals: true } } }),
        db.salesLead.count({ where: { dealerId, appointmentStatus: 'requested_not_booked' } }),
        db.conversation.groupBy({ by: ['primaryChannel'], where: scope, _count: { _all: true } }),
        db.message.groupBy({ by: ['channel', 'author'], where: { conversation: scope }, _count: { _all: true } }),
        db.aiConfig.findUnique({ where: { dealerId }, select: { autoReply: true } }),
        db.emailIntegration.findUnique({ where: { dealerId } }),
        db.whatsAppIntegration.findMany({ where: { dealerId, targetType: { in: ['guest', 'both'] } } }),
        db.dealerDmsSelection.findUnique({ where: { dealerId } }),
      ]);
      const contacts = await db.guest.findMany({ where: { dealerId, id: { in: [...new Set([...leads, ...appointmentRequests].map(lead => lead.guestId))] } }, select: contactSelect });
      const byId = new Map(contacts.map(row => [row.id, contact(row)]));
      const describeLead = lead => ({ id: lead.id, conversationId: lead.conversationId, contact: byId.get(lead.guestId) || null,
        facts: lead.facts, scoring: lead.scoring, handoffStatus: lead.handoffStatus, suggestions: lead.suggestions, appointmentStatus: lead.appointmentStatus, updatedAt: lead.updatedAt });
      const channels = channelCounts.map(row => ({ channel: row.primaryChannel, conversations: row._count._all,
        received: messageCounts.filter(item => item.channel === row.primaryChannel && item.author === 'guest').reduce((sum, item) => sum + item._count._all, 0),
        sentOrDrafted: messageCounts.filter(item => item.channel === row.primaryChannel && item.author !== 'guest').reduce((sum, item) => sum + item._count._all, 0) }));
      return {
        dealer, access: trialStatus(dealer), user: profile, team,
        counts: { conversations: channelCounts.reduce((sum, row) => sum + row._count._all, 0), leads: leadCount, qualifiedLeads: qualifiedCount, appointmentRequests: requestCount,
          receivedMessages: messageCounts.filter(row => row.author === 'guest').reduce((sum, row) => sum + row._count._all, 0) },
        channels,
        conversations: conversations.map(row => ({ id: row.id, subject: row.subject, channel: row.primaryChannel, aiStatus: row.aiStatus, lastAt: row.lastAt,
          contact: contact(row.guest), preview: row.messages[0]?.body || row.summary })),
        leads: leads.map(describeLead), appointmentRequests: appointmentRequests.map(describeLead),
        automation: { autoReply: ai?.autoReply !== false && dealer.aiMode === 'Autonomous' && trialStatus(dealer).canSend, engine: 'rules' },
        integrations: {
          email: { ...emailConnectionState(email), canConnect: { google: Boolean((env.GOOGLE_CLIENT_ID || env.GOOGLE_OAUTH_CLIENT_ID) && (env.GOOGLE_CLIENT_SECRET || env.GOOGLE_OAUTH_CLIENT_SECRET)), microsoft: Boolean((env.MICROSOFT_OAUTH_CLIENT_ID || env.MICROSOFT_CLIENT_ID) && (env.MICROSOFT_OAUTH_CLIENT_SECRET || env.MICROSOFT_CLIENT_SECRET)) } },
          whatsapp: whatsapp.map(row => ({ id: row.id, connected: verifiedConnection(row), number: row.displayPhoneNumber || row.phoneNumber, phoneNumberId: row.phoneNumberId,
            wabaId: row.wabaId, targetType: row.targetType, onboardingMode: row.onboardingMode, sync: syncSummary(row), accountEvent: row.accountEvent, lastError: row.lastError,
            tokenExpiresAt: row.tokenExpiresAt, lastInboundAt: row.lastInboundAt, lastOutboundAt: row.lastOutboundAt })),
          dms: describeDms(dms), dmsOptions: DMS_OPTIONS,
        },
        capabilities: { inventory: false, calendar: false, offers: false }, limits: { conversations: 100, leads: 100, appointmentRequests: 100, team: 100 }, fetchedAt: new Date().toISOString(),
      };
    },
    async conversation(user, id) {
      const row = await db.conversation.findFirst({ where: { id, guest: { dealerId: user.dealerId } },
        select: { id: true, subject: true, primaryChannel: true, aiStatus: true, guest: { select: contactSelect },
          messages: { orderBy: [{ at: 'desc' }, { id: 'desc' }], take: 200, select: messageSelect } } });
      if (!row) throw fail('Conversation not found', 404);
      return { id: row.id, subject: row.subject, channel: row.primaryChannel, aiStatus: row.aiStatus, contact: contact(row.guest), messages: row.messages.reverse(), limit: 200 };
    },
    async settings(user, input) {
      requireManager(user);
      if (!input || Object.keys(input).some(key => !['name', 'email'].includes(key)) || typeof input.name !== 'string' || !input.name.trim() || input.name.trim().length > 120 || typeof input.email !== 'string' || (input.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim()))) throw fail('Provide a workspace name and valid email address');
      return db.dealer.update({ where: { id: user.dealerId }, data: { name: input.name.trim(), email: input.email.trim().toLowerCase() }, select: { id: true, name: true, email: true } });
    },
    async automation(user, input) {
      requireManager(user);
      if (!input || Object.keys(input).some(key => key !== 'autoReply') || typeof input.autoReply !== 'boolean') throw fail('Provide an autoReply boolean');
      return db.$transaction(async tx => {
        await tx.dealer.update({ where: { id: user.dealerId }, data: { aiMode: input.autoReply ? 'Autonomous' : 'Manual' } });
        return tx.aiConfig.upsert({ where: { dealerId: user.dealerId }, create: { dealerId: user.dealerId, autoReply: input.autoReply }, update: { autoReply: input.autoReply }, select: { autoReply: true } });
      });
    },
  };
}
