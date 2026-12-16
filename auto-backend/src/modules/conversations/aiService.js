import { trialStatus } from '../auth/trialAccess.js';
import { randomUUID } from 'node:crypto';
import { prisma } from '../../config/database.js';
import { InventoryGateway } from '../../inventory.js';
import { planReply } from '../../agent.js';

// Provider pipelines own delivery, recovery and message deduplication. This hook
// only updates sales state and drafts a reply, in the caller's transaction.
export function createSalesAutomation({ db = prisma, inventory = new InventoryGateway() } = {}) {
  return async function processSalesMessage({ dealerId, conversationId, messageText, channel, database }) {
    const work = async tx => {
      const conversation = await tx.conversation.findFirst({ where: { id: conversationId, guest: { dealerId } }, include: { guest: true } });
      if (!conversation) throw new Error('Conversation does not belong to this dealer');
      if (!trialStatus(await tx.dealer.findUnique({ where: { id: dealerId } })).canSend) return { replyText: '', message: null, requiresApproval: true, aiStatus: 'human-takeover', knowledgeUsed: [] };
      const key = { dealerId_guestId: { dealerId, guestId: conversation.guestId } };
      const existing = await tx.salesLead.findUnique({ where: key });
      const stock = await inventory.search(dealerId, messageText);
      const plan = planReply({ content: messageText, facts: { ...existing?.facts, contactConfirmed: true }, inventory: stock });
      const manual = existing?.handoffStatus === 'claimed' || ['human-takeover', 'escalated'].includes(conversation.aiStatus);
      const handoffStatus = plan.facts.optedOut ? 'closed' : existing?.handoffStatus === 'claimed' ? 'claimed'
        : plan.scoring.qualified || plan.facts.appointmentRequested ? 'pending' : existing?.handoffStatus || 'none';
      const data = { conversationId, facts: plan.facts, scoring: plan.scoring, suggestions: plan.suggestions,
        handoffStatus, appointmentStatus: plan.facts.appointmentRequested ? 'requested_not_booked' : null };
      await tx.salesLead.upsert({ where: key, create: { dealerId, guestId: conversation.guestId, ...data }, update: data });
      const replyText = manual ? '' : plan.reply || '';
      const message = replyText ? await tx.message.create({ data: { id: `m-auto-${randomUUID()}`, conversationId,
        author: 'ai', channel, body: replyText, at: new Date().toISOString(), deliveryStatus: 'pending' } }) : null;
      return { replyText, message, requiresApproval: manual || plan.facts.optedOut === true,
        aiStatus: manual ? 'human-takeover' : 'ai-handling', knowledgeUsed: [] };
    };
    return database ? work(database) : db.$transaction(work, { timeout: 90000, maxWait: 10000 });
  };
}

// Export name retained to satisfy the reused provider runtime contract.
export const processGuestMessageAI = createSalesAutomation();
