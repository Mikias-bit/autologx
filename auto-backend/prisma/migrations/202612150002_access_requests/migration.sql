CREATE TABLE "DealerAccessRequest" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "email" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "organization" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "notificationStatus" TEXT NOT NULL DEFAULT 'pending',
  "notificationAttemptAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "DealerAccessRequest_email_key" ON "DealerAccessRequest"("email");
CREATE INDEX "DealerAccessRequest_status_createdAt_idx" ON "DealerAccessRequest"("status", "createdAt");
