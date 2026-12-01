import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.js';
import { errorResponse } from '../../utils/response.js';
import { prisma } from '../../config/database.js';
import { createWhatsAppInbox } from './WhatsAppInboxService.js';
import { createWhatsAppManualService } from './WhatsAppManualService.js';
import { withGmailMailboxLock } from '../email/gmail/runtime.js';
import { WhatsAppMessagingService } from './WhatsAppMessagingService.js';
import { createMetaClient } from './MetaClient.js';
import { getThreads, handleAction, verifyWebhook, handleWebhook, sendTestMessage, handleEmbeddedSignupExchange,
 replyToWhatsAppThread, handleManualConnect, getWhatsAppStatusController, disconnectWhatsAppController } from './whatsappController.js';
export const requireWhatsAppManager = (req, res, next) => {
 if (req.user?.role !== 'manager') return errorResponse(res, 'Dealer manager access required', 403);
 if (req.body?.dealerId && req.body.dealerId !== req.user.dealerId) return errorResponse(res, 'Cross-tenant access forbidden', 403);
 req.verifiedDealerId = req.user.dealerId;
 next();
};
const router = Router();
const inbox = createWhatsAppInbox(prisma);
const messaging = new WhatsAppMessagingService({ db: prisma, request: createMetaClient() });
const manual = createWhatsAppManualService({ db: prisma, withLock: withGmailMailboxLock, send: options => messaging.send(options) });
for (const [path, method] of [['reply', 'reply'], ['handling', 'handling']]) {
 router.post(`/conversations/:id/${path}`, authenticate, async (req, res, next) => {
  try { res.set('Cache-Control', 'no-store').json({ success: true, data: await manual[method](req.user, req.params.id, req.body) }); }
  catch (error) {
   if ([400, 403, 404, 409, 422, 503].includes(error.status)) return errorResponse(res, error.message, error.status);
   next(error);
  }
 });
}
router.get('/inbox', authenticate, async (req, res, next) => {
 try { res.set('Cache-Control', 'no-store').json({ success: true, data: await inbox.list(req.user.dealerId) }); }
 catch (error) { next(error); }
});
router.get('/inbox/:id', authenticate, async (req, res, next) => {
 try { res.set('Cache-Control', 'no-store').json({ success: true, data: await inbox.detail(req.user.dealerId, req.params.id) }); }
 catch (error) { next(error); }
});
router.get('/webhook', verifyWebhook);
router.post('/webhook', handleWebhook);
router.get('/threads', authenticate, getThreads);
router.post('/threads/:id/reply', authenticate, requireWhatsAppManager, replyToWhatsAppThread);
router.post('/action', authenticate, handleAction);
router.get('/status', authenticate, requireWhatsAppManager, getWhatsAppStatusController);
router.post('/disconnect', authenticate, requireWhatsAppManager, disconnectWhatsAppController);
router.post('/send', authenticate, requireWhatsAppManager, sendTestMessage);
router.post('/embedded-signup', authenticate, requireWhatsAppManager, handleEmbeddedSignupExchange);
router.post('/connect-manual', authenticate, requireWhatsAppManager, handleManualConnect);
export default router;
