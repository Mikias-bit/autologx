ALTER TABLE "Dealer" ADD COLUMN "accessPlan" TEXT NOT NULL DEFAULT 'standard',
ADD COLUMN "trialStartedAt" TIMESTAMP(3), ADD COLUMN "trialEndsAt" TIMESTAMP(3),
ADD COLUMN "trialMessageLimit" INTEGER NOT NULL DEFAULT 200,
ADD COLUMN "trialMessagesUsed" INTEGER NOT NULL DEFAULT 0, ADD COLUMN "companyAddress" TEXT;
ALTER TABLE "DealerAccessRequest" ADD COLUMN "companyAddress" TEXT,
ADD COLUMN "verificationTokenHash" TEXT, ADD COLUMN "verificationExpiresAt" TIMESTAMP(3),
ADD COLUMN "verificationSentAt" TIMESTAMP(3), ADD COLUMN "verificationWindowStart" TIMESTAMP(3),
ADD COLUMN "verificationSendCount" INTEGER NOT NULL DEFAULT 0, ADD COLUMN "verifiedAt" TIMESTAMP(3);
CREATE UNIQUE INDEX "DealerAccessRequest_verificationTokenHash_key" ON "DealerAccessRequest"("verificationTokenHash");
ALTER TABLE "DealerOnboardingInvite" ADD COLUMN "deliveryStatus" TEXT NOT NULL DEFAULT 'manual-review';
