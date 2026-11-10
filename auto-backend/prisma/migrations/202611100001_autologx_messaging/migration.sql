-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "Dealer" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL DEFAULT '',
    "whatsappNumber" TEXT NOT NULL DEFAULT '',
    "onboardingSteps" TEXT NOT NULL DEFAULT '[]',
    "aiMode" TEXT NOT NULL DEFAULT 'Autonomous',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Dealer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalesLead" (
    "id" TEXT NOT NULL,
    "dealerId" TEXT NOT NULL,
    "guestId" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "facts" JSONB NOT NULL DEFAULT '{}',
    "scoring" JSONB NOT NULL DEFAULT '{}',
    "handoffStatus" TEXT NOT NULL DEFAULT 'none',
    "suggestions" JSONB NOT NULL DEFAULT '[]',
    "appointmentStatus" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SalesLead_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "dealerId" TEXT,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL DEFAULT '',
    "role" TEXT NOT NULL,
    "title" TEXT NOT NULL DEFAULT 'Staff',
    "phone" TEXT NOT NULL DEFAULT '',
    "initials" TEXT NOT NULL DEFAULT '',
    "lastActive" TEXT NOT NULL DEFAULT 'now',
    "whatsapp" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Guest" (
    "id" TEXT NOT NULL,
    "mewsId" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "dealerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "room" TEXT,
    "country" TEXT NOT NULL,
    "language" TEXT NOT NULL,
    "vip" BOOLEAN NOT NULL DEFAULT false,
    "previousStays" INTEGER NOT NULL DEFAULT 0,
    "tags" VARCHAR(2048) NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Guest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Conversation" (
    "id" TEXT NOT NULL,
    "guestId" TEXT NOT NULL,
    "stage" TEXT NOT NULL,
    "primaryChannel" TEXT NOT NULL,
    "aiStatus" TEXT NOT NULL,
    "sentiment" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "suggestedReply" TEXT NOT NULL,
    "knowledgeUsed" VARCHAR(2048) NOT NULL DEFAULT '[]',
    "upsellIdeas" VARCHAR(2048) NOT NULL DEFAULT '[]',
    "taskIds" VARCHAR(2048) NOT NULL DEFAULT '[]',
    "escalation" TEXT,
    "unread" INTEGER NOT NULL DEFAULT 0,
    "lastAt" TEXT NOT NULL,
    "aiHandledCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Conversation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Message" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "author" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "at" TEXT NOT NULL,
    "staffName" TEXT,
    "knowledge" TEXT NOT NULL DEFAULT '[]',
    "buttons" TEXT NOT NULL DEFAULT '[]',
    "confidence" DOUBLE PRECISION,
    "deliveryStatus" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Message_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ActivityItem" (
    "id" TEXT NOT NULL,
    "dealerId" TEXT NOT NULL,
    "at" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "meta" TEXT,

    CONSTRAINT "ActivityItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WaThread" (
    "id" TEXT NOT NULL,
    "dealerId" TEXT NOT NULL,
    "contact" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "department" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WaThread_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WaMessage" (
    "id" TEXT NOT NULL,
    "threadId" TEXT NOT NULL,
    "dealerId" TEXT NOT NULL,
    "from" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "at" TEXT NOT NULL,
    "buttons" TEXT NOT NULL DEFAULT '[]',
    "chosen" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WaMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailIntegration" (
    "imapUser" TEXT,
    "smtpUser" TEXT,
    "imapPassword" TEXT,
    "smtpPassword" TEXT,
    "imapSecurity" TEXT,
    "smtpSecurity" TEXT,
    "imapMailboxKey" TEXT,
    "imapUidValidity" TEXT,
    "imapLastUid" TEXT,
    "imapRecoveryUntilUid" TEXT,
    "mailVerifiedAt" TIMESTAMP(3),
    "id" TEXT NOT NULL,
    "dealerId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'credentials',
    "imapHost" TEXT,
    "imapPort" INTEGER,
    "smtpHost" TEXT,
    "smtpPort" INTEGER,
    "accessToken" TEXT,
    "refreshToken" TEXT,
    "tokenExpiry" TIMESTAMP(3),
    "scope" TEXT,
    "watchExpiresAt" TIMESTAMP(3),
    "watchError" TEXT,
    "lastDeltaLink" TEXT,
    "graphSubscriptionId" TEXT,
    "graphClientState" TEXT,
    "microsoftConnectedAt" TIMESTAMP(3),
    "microsoftRetryAt" TIMESTAMP(3),
    "historyId" TEXT,
    "lastSyncAt" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'connected',
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmailIntegration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WhatsAppIntegration" (
    "id" TEXT NOT NULL,
    "dealerId" TEXT NOT NULL,
    "targetType" TEXT NOT NULL,
    "phoneNumber" TEXT NOT NULL,
    "displayPhoneNumber" TEXT,
    "phoneNumberId" TEXT,
    "wabaId" TEXT,
    "accessToken" TEXT,
    "status" TEXT NOT NULL DEFAULT 'connected',
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "verifiedAt" TIMESTAMP(3),
    "tokenExpiresAt" TIMESTAMP(3),
    "lastInboundAt" TIMESTAMP(3),
    "lastOutboundAt" TIMESTAMP(3),
    "onboardingMode" TEXT NOT NULL DEFAULT 'standard',
    "historySyncStatus" TEXT,
    "contactSyncStatus" TEXT,
    "syncError" TEXT,
    "lastDeliveryStatus" TEXT,

    CONSTRAINT "WhatsAppIntegration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiConfig" (
    "id" TEXT NOT NULL,
    "dealerId" TEXT NOT NULL,
    "tone" TEXT NOT NULL DEFAULT 'warm',
    "autonomyLevel" TEXT NOT NULL DEFAULT 'Autonomous',
    "autoReply" BOOLEAN NOT NULL DEFAULT true,
    "rulesJson" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OnboardingState" (
    "id" TEXT NOT NULL,
    "dealerId" TEXT NOT NULL,
    "pmsDone" BOOLEAN NOT NULL DEFAULT false,
    "emailDone" BOOLEAN NOT NULL DEFAULT false,
    "guestWaDone" BOOLEAN NOT NULL DEFAULT false,
    "internalWaDone" BOOLEAN NOT NULL DEFAULT false,
    "kbDone" BOOLEAN NOT NULL DEFAULT false,
    "usersDone" BOOLEAN NOT NULL DEFAULT false,
    "aiDone" BOOLEAN NOT NULL DEFAULT false,
    "currentStep" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OnboardingState_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConsumedOAuthToken" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "dealerId" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "consumedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ConsumedOAuthToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GmailMailboxLock" (
    "dealerId" TEXT NOT NULL,
    "token" TEXT,
    "expiresAt" TIMESTAMP(3),

    CONSTRAINT "GmailMailboxLock_pkey" PRIMARY KEY ("dealerId")
);

-- CreateTable
CREATE TABLE "GmailInboundMessage" (
    "id" TEXT NOT NULL,
    "dealerId" TEXT NOT NULL,
    "mailbox" TEXT NOT NULL,
    "providerMessageId" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "threadId" TEXT,
    "sender" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "internetMessageId" TEXT,
    "receivedAt" TIMESTAMP(3) NOT NULL,
    "suppressReply" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "automationResult" JSONB,
    "replyStatus" TEXT NOT NULL DEFAULT 'pending',
    "outboundMessageId" TEXT,
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GmailInboundMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MicrosoftInboundMessage" (
    "id" TEXT NOT NULL,
    "dealerId" TEXT NOT NULL,
    "mailbox" TEXT NOT NULL,
    "providerMessageId" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "threadId" TEXT,
    "sender" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "internetMessageId" TEXT,
    "receivedAt" TIMESTAMP(3) NOT NULL,
    "suppressReply" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "automationResult" JSONB,
    "replyStatus" TEXT NOT NULL DEFAULT 'pending',
    "outboundMessageId" TEXT,
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MicrosoftInboundMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MicrosoftSyncJob" (
    "dealerId" TEXT NOT NULL,
    "revision" TEXT NOT NULL,
    "renew" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MicrosoftSyncJob_pkey" PRIMARY KEY ("dealerId")
);

-- CreateTable
CREATE TABLE "ImapInboundMessage" (
    "id" TEXT NOT NULL,
    "dealerId" TEXT NOT NULL,
    "mailboxKey" TEXT NOT NULL,
    "mailbox" TEXT NOT NULL,
    "providerMessageId" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "threadId" TEXT,
    "sender" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "internetMessageId" TEXT,
    "receivedAt" TIMESTAMP(3) NOT NULL,
    "suppressReply" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "automationResult" JSONB,
    "replyStatus" TEXT NOT NULL DEFAULT 'pending',
    "outboundMessageId" TEXT,
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ImapInboundMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WhatsAppReceipt" (
    "id" TEXT NOT NULL,
    "dealerId" TEXT NOT NULL,
    "phoneNumberId" TEXT NOT NULL,
    "sender" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "replyText" TEXT,
    "replyMessageId" TEXT,
    "providerMessageId" TEXT,
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WhatsAppReceipt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SalesLead_dealerId_handoffStatus_idx" ON "SalesLead"("dealerId", "handoffStatus");

-- CreateIndex
CREATE UNIQUE INDEX "SalesLead_dealerId_guestId_key" ON "SalesLead"("dealerId", "guestId");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_dealerId_idx" ON "User"("dealerId");

-- CreateIndex
CREATE INDEX "Guest_dealerId_name_idx" ON "Guest"("dealerId", "name");

-- CreateIndex
CREATE INDEX "Guest_dealerId_mewsId_idx" ON "Guest"("dealerId", "mewsId");

-- CreateIndex
CREATE INDEX "Guest_dealerId_idx" ON "Guest"("dealerId");

-- CreateIndex
CREATE INDEX "Conversation_guestId_idx" ON "Conversation"("guestId");

-- CreateIndex
CREATE INDEX "Message_conversationId_idx" ON "Message"("conversationId");

-- CreateIndex
CREATE INDEX "ActivityItem_dealerId_at_idx" ON "ActivityItem"("dealerId", "at");

-- CreateIndex
CREATE INDEX "ActivityItem_dealerId_idx" ON "ActivityItem"("dealerId");

-- CreateIndex
CREATE INDEX "WaThread_dealerId_idx" ON "WaThread"("dealerId");

-- CreateIndex
CREATE INDEX "WaMessage_threadId_idx" ON "WaMessage"("threadId");

-- CreateIndex
CREATE INDEX "WaMessage_dealerId_idx" ON "WaMessage"("dealerId");

-- CreateIndex
CREATE UNIQUE INDEX "EmailIntegration_dealerId_key" ON "EmailIntegration"("dealerId");

-- CreateIndex
CREATE UNIQUE INDEX "EmailIntegration_graphSubscriptionId_key" ON "EmailIntegration"("graphSubscriptionId");

-- CreateIndex
CREATE INDEX "WhatsAppIntegration_dealerId_idx" ON "WhatsAppIntegration"("dealerId");

-- CreateIndex
CREATE UNIQUE INDEX "WhatsAppIntegration_dealerId_targetType_key" ON "WhatsAppIntegration"("dealerId", "targetType");

-- CreateIndex
CREATE UNIQUE INDEX "WhatsAppIntegration_phoneNumberId_key" ON "WhatsAppIntegration"("phoneNumberId");

-- CreateIndex
CREATE UNIQUE INDEX "AiConfig_dealerId_key" ON "AiConfig"("dealerId");

-- CreateIndex
CREATE UNIQUE INDEX "OnboardingState_dealerId_key" ON "OnboardingState"("dealerId");

-- CreateIndex
CREATE UNIQUE INDEX "ConsumedOAuthToken_tokenHash_key" ON "ConsumedOAuthToken"("tokenHash");

-- CreateIndex
CREATE INDEX "ConsumedOAuthToken_expiresAt_idx" ON "ConsumedOAuthToken"("expiresAt");

-- CreateIndex
CREATE INDEX "ConsumedOAuthToken_dealerId_idx" ON "ConsumedOAuthToken"("dealerId");

-- CreateIndex
CREATE INDEX "GmailInboundMessage_dealerId_status_idx" ON "GmailInboundMessage"("dealerId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "GmailInboundMessage_dealerId_mailbox_providerMessageId_key" ON "GmailInboundMessage"("dealerId", "mailbox", "providerMessageId");

-- CreateIndex
CREATE INDEX "MicrosoftInboundMessage_dealerId_status_idx" ON "MicrosoftInboundMessage"("dealerId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "MicrosoftInboundMessage_dealerId_mailbox_providerMessageId_key" ON "MicrosoftInboundMessage"("dealerId", "mailbox", "providerMessageId");

-- CreateIndex
CREATE INDEX "ImapInboundMessage_dealerId_status_idx" ON "ImapInboundMessage"("dealerId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ImapInboundMessage_dealerId_mailbox_providerMessageId_key" ON "ImapInboundMessage"("dealerId", "mailbox", "providerMessageId");

-- CreateIndex
CREATE INDEX "WhatsAppReceipt_dealerId_status_idx" ON "WhatsAppReceipt"("dealerId", "status");

-- AddForeignKey
ALTER TABLE "Conversation" ADD CONSTRAINT "Conversation_guestId_fkey" FOREIGN KEY ("guestId") REFERENCES "Guest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Message" ADD CONSTRAINT "Message_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "Conversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WaMessage" ADD CONSTRAINT "WaMessage_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "WaThread"("id") ON DELETE CASCADE ON UPDATE CASCADE;

