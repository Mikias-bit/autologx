ALTER TABLE "Guest" ADD COLUMN "whatsappUserId" TEXT,
  ADD COLUMN "whatsappWabaId" TEXT, ADD COLUMN "whatsappUsername" TEXT;
ALTER TABLE "WhatsAppIntegration" ADD COLUMN "syncStartedAt" TIMESTAMP(3),
  ADD COLUMN "syncUpdatedAt" TIMESTAMP(3),
  ADD COLUMN "historySyncRequestId" TEXT,
  ADD COLUMN "contactSyncRequestId" TEXT,
  ADD COLUMN "historySyncProgress" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "accountEvent" TEXT,
  ADD COLUMN "accountEventAt" TIMESTAMP(3);
CREATE TABLE "WhatsAppIdentityAlias" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "dealerId" TEXT NOT NULL,
  "wabaId" TEXT NOT NULL,
  "identity" TEXT NOT NULL,
  "contactKey" TEXT NOT NULL
);
CREATE UNIQUE INDEX "WhatsAppIdentityAlias_dealerId_wabaId_identity_key"
  ON "WhatsAppIdentityAlias"("dealerId", "wabaId", "identity");
