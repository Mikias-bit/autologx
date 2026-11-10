-- AlterTable
ALTER TABLE "Dealer" ADD COLUMN     "onboardingCompletedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "OnboardingState" ADD COLUMN     "dmsDone" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "DealerDmsSelection" (
    "id" TEXT NOT NULL,
    "dealerId" TEXT NOT NULL,
    "providerKey" TEXT NOT NULL,
    "otherName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DealerDmsSelection_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DealerDmsSelection_dealerId_key" ON "DealerDmsSelection"("dealerId");

-- AddForeignKey
ALTER TABLE "DealerDmsSelection" ADD CONSTRAINT "DealerDmsSelection_dealerId_fkey" FOREIGN KEY ("dealerId") REFERENCES "Dealer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

