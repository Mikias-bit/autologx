ALTER TABLE "User" ADD COLUMN "netlifyIdentityId" TEXT, ADD COLUMN "netlifyIdentityIssuer" TEXT;
CREATE UNIQUE INDEX "User_netlifyIdentityId_key" ON "User"("netlifyIdentityId");
CREATE TABLE "DealerOnboardingInvite" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "dealerId" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "role" TEXT NOT NULL DEFAULT 'manager',
  "approvedBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "acceptedAt" TIMESTAMP(3),
  "identityId" TEXT,
  "revokedAt" TIMESTAMP(3)
);
CREATE UNIQUE INDEX "DealerOnboardingInvite_email_key" ON "DealerOnboardingInvite"("email");
CREATE UNIQUE INDEX "DealerOnboardingInvite_identityId_key" ON "DealerOnboardingInvite"("identityId");
CREATE INDEX "DealerOnboardingInvite_dealerId_idx" ON "DealerOnboardingInvite"("dealerId");
