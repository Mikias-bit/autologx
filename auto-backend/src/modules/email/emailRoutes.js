import { requireGmailManager } from './gmail/gmailRoutes.js';
import { Router } from 'express';
import {
  initiateGoogleOAuthController,
  googleOAuthCallbackController,
  testConnectionController,
  inboundEmailController,
  sendEmailController,
  syncGmailController,
  initiateMicrosoftOAuthController,
  microsoftOAuthCallbackController,
  syncMicrosoftController,
  testMicrosoftConnectionController,
  getEmailStatusController,
  disconnectEmailController,
} from './emailController.js';
import { authenticate } from '../../middlewares/auth.js';

const router = Router();

// Google OAuth 2.0 Initiation & Callback Routes
router.get('/oauth/google', authenticate, requireGmailManager, initiateGoogleOAuthController);
router.get('/oauth/google/callback', googleOAuthCallbackController);

// Microsoft Identity Platform OAuth 2.0 Initiation & Callback Routes
router.get('/oauth/microsoft', authenticate, requireGmailManager, initiateMicrosoftOAuthController);
router.get('/oauth/microsoft/callback', microsoftOAuthCallbackController);

const resolveEmailAuth = authenticate;

// Email integration status and disconnect (Authenticated)
router.get('/status', authenticate, getEmailStatusController);
router.post('/disconnect', authenticate, requireGmailManager, disconnectEmailController);

// Gmail & Microsoft Inbox Synchronization (Authenticated)
router.post('/sync', resolveEmailAuth, syncGmailController);
router.post('/sync/microsoft', resolveEmailAuth, syncMicrosoftController);

// Test mail server connection (IMAP / SMTP socket handshake or Microsoft Graph)
router.post('/test-connection', authenticate, requireGmailManager, testConnectionController);
router.post('/test-connection/microsoft', resolveEmailAuth, testMicrosoftConnectionController);

// Inbound email receiver (Webhook from email gateway / IMAP fetcher)
// Inbound traffic is accepted only through the authenticated provider pipelines.

// Outbound email dispatcher (Authenticated)
router.post('/send', resolveEmailAuth, sendEmailController);

export default router;


