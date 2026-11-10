import { gmailClient } from './gmailClient.js';
import { microsoftClient } from './microsoftClient.js';
import { imapClient } from './imapClient.js';
import { smtpClient } from './smtpClient.js';
import { prisma } from '../../config/database.js';

/**
 * Factory providing unified interface for supported email providers (Google Workspace, Microsoft 365, IMAP/SMTP)
 */
export const emailProviderFactory = {
  /**
   * Resolves static provider metadata and OAuth helper by provider key ('google' | 'microsoft')
   */
  getProvider(name) {
    const key = (name || '').toLowerCase();
    if (key === 'google') {
      return {
        name: 'google',
        client: gmailClient,
        getOAuthUrl: (dealerId, redirectBack, origin) => gmailClient.getGoogleOAuthUrl(dealerId, redirectBack, origin),
      };
    } else if (key === 'microsoft') {
      return {
        name: 'microsoft',
        client: microsoftClient,
        getOAuthUrl: (dealerId, redirectBack, origin) => microsoftClient.getMicrosoftOAuthUrl(dealerId, redirectBack, origin),
      };
    } else if (key === 'credentials' || key === 'hostinger') {
      return {
        name: 'credentials',
        imapClient,
        smtpClient,
      };
    }
    return null;
  },

  /**
   * Resolves the configured provider client for a specific dealer
   */
  async getProviderForDealer(dealerId) {
    if (!dealerId) {
      throw new Error('dealerId is required to resolve email provider');
    }

    const integration = await prisma.emailIntegration.findUnique({
      where: { dealerId },
    });

    const providerType = integration?.provider?.toLowerCase() || 'none';

    return {
      type: providerType,
      integration,
      isConfigured: Boolean(integration && integration.status === 'connected'),

      async sendEmail(options) {
        if (providerType === 'google') {
          return await gmailClient.sendGuestGmail(options);
        } else if (providerType === 'microsoft') {
          return await microsoftClient.sendGuestMicrosoftMail(options);
        } else if (providerType === 'credentials' || providerType === 'hostinger') {
          return await smtpClient.sendSmtpGuestMail({
            ...options,
            dealerId,
            to: options.to || options.toEmail,
            subject: options.subject,
            bodyText: options.bodyText || options.text,
            threadId: options.threadId,
          });
        } else {
          throw new Error(`Outbound email dispatch not configured for provider '${providerType}'`);
        }
      },

      async fetchRecentMessages(maxResults = 10) {
        if (providerType === 'google') {
          return await gmailClient.fetchRecentGmailMessages(dealerId, maxResults);
        } else if (providerType === 'microsoft') {
          return await microsoftClient.fetchRecentMicrosoftMessages(dealerId, maxResults);
        } else if (providerType === 'credentials' || providerType === 'hostinger') {
          return await imapClient.fetchRecentImapMessages(dealerId, maxResults);
        } else {
          return [];
        }
      },

      async testConnection() {
        if (providerType === 'google') {
          const { accessToken, email } = await gmailClient.getValidAccessTokenForDealer(dealerId);
          const profile = await gmailClient.getAuthenticatedGmailAddress(accessToken);
          return {
            success: true,
            verified: true,
            provider: 'google',
            email: profile.email || email,
            status: 'connected',
          };
        } else if (providerType === 'microsoft') {
          return await microsoftClient.testConnection(dealerId);
        } else if (providerType === 'credentials' || providerType === 'hostinger') {
          const { ImapSmtpEmailAdapter } = await import('./imap/ImapSmtpEmailAdapter.js');
          await new ImapSmtpEmailAdapter(integration).verifyConnection();
          return {
            success: true,
            verified: true,
            provider: 'credentials',
            email: integration.email,
            status: 'connected',
          };
        } else {
          return {
            success: false,
            verified: false,
            provider: providerType,
            message: 'No supported email provider connected',
          };
        }
      },
    };
  },
};

