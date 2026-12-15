import express from 'express';
import { config } from './config/env.js';
import { browserCors } from './middlewares/browserCors.js';
import { prisma } from './config/database.js';
import { authenticate } from './middlewares/auth.js';
import { realtimeService } from './services/realtimeService.js';
import emailRoutes from './modules/email/emailRoutes.js';
import whatsappRoutes from './modules/whatsapp/whatsappRoutes.js';
import { verifyWebhook, handleWebhook } from './modules/whatsapp/whatsappController.js';
import { googleOAuthCallbackController, microsoftOAuthCallbackController } from './modules/email/emailController.js';
import { gmailPushHandler, gmailWorkerRouter, gmailManagerRouter } from './modules/email/gmail/gmailRoutes.js';
import { microsoftPushHandler } from './modules/email/microsoft/runtime.js';
import { microsoftWorkerRouter, microsoftManagerRouter } from './modules/email/microsoft/microsoftRoutes.js';
import { imapWorkerRouter, imapManagerRouter } from './modules/email/imap/imapRoutes.js';
import onboardingRoutes from './modules/onboarding/onboardingRoutes.js';
import workspaceRoutes from './modules/workspace/workspaceRoutes.js';
import identityRoutes from './modules/auth/identityRoutes.js';

export function createApp() {
 const app = express();
 app.disable('x-powered-by');
 app.use(browserCors(config.frontendUrls));
 app.use(express.json({ limit: '10mb', verify(req, res, body) { req.rawBody = Buffer.from(body); } }));
 app.get('/health', (req, res) => res.json({ service: 'autologx', status: 'ok' }));
 app.get('/api/health', async (req, res) => {
  try { await prisma.$queryRaw`SELECT 1`; res.json({ service: 'autologx', database: 'connected' }); }
  catch { res.status(503).json({ service: 'autologx', database: 'unavailable' }); }
 });
 app.post(['/api/webhooks/email/google/pubsub', '/api/email-provider-webhooks/google/pubsub'], gmailPushHandler);
 app.post(['/api/webhooks/email/microsoft/notifications', '/api/email-provider-webhooks/microsoft/notifications'], microsoftPushHandler);
 app.use(['/api/workers/email', '/api/email-workers'], imapWorkerRouter, microsoftWorkerRouter, gmailWorkerRouter);
 app.use('/api/email/gmail', gmailManagerRouter);
 app.use('/api/email/microsoft', microsoftManagerRouter);
 app.use('/api/email/imap', imapManagerRouter);
 app.use('/api/email', emailRoutes);
 app.use('/api/onboarding', onboardingRoutes);
 app.use('/api/workspace', workspaceRoutes);
 app.use('/api/auth', identityRoutes);
 app.get('/api/email-integrations/google/callback', googleOAuthCallbackController);
 app.get('/api/email-integrations/microsoft/callback', microsoftOAuthCallbackController);
 app.use('/api/whatsapp', whatsappRoutes);
 app.get(['/api/webhooks/whatsapp', '/api/webhooks/whatsapp/:dealerId'], verifyWebhook);
 app.post(['/api/webhooks/whatsapp', '/api/webhooks/whatsapp/:dealerId'], handleWebhook);
 app.get('/api/leads', authenticate, async (req, res, next) => {
  try { res.json({ data: await prisma.salesLead.findMany({ where: { dealerId: req.user.dealerId }, orderBy: { updatedAt: 'desc' }, take: 100 }) }); }
  catch (error) { next(error); }
 });
 app.post('/api/leads/:id/claim', authenticate, async (req, res, next) => {
  try {
   if (!['manager', 'advisor'].includes(req.user.role)) return res.sendStatus(403);
   const lead = await prisma.salesLead.findFirst({ where: { id: req.params.id, dealerId: req.user.dealerId } });
   if (!lead) return res.sendStatus(404);
   await prisma.$transaction(async tx => {
    await tx.salesLead.update({ where: { id: lead.id }, data: { handoffStatus: 'claimed' } });
    await tx.conversation.update({ where: { id: lead.conversationId }, data: { aiStatus: 'human-takeover' } });
   });
   res.json({ success: true });
  } catch (error) { next(error); }
 });
 app.get('/api/events', authenticate, (req, res) => {
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
  res.flushHeaders();
  const unsubscribe = realtimeService.subscribe(req.user.dealerId, ({ event, payload }) => res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`));
  const keepalive = setInterval(() => res.write(': keepalive\n\n'), 25000);
  req.on('close', () => { clearInterval(keepalive); unsubscribe(); });
 });
 app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  console.error('Autologx request failed', { type: error.constructor.name });
  res.status(error.status || 500).json({ success: false, message: 'Request failed' });
 });
 return app;
}
