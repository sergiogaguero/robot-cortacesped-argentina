-- AlterTable
ALTER TABLE "Lead" ADD COLUMN "nextFollowUpAt" TIMESTAMP(3),
ADD COLUMN "nextFollowUpNote" TEXT;

-- AlterTable
ALTER TABLE "Order" ADD COLUMN "nextFollowUpAt" TIMESTAMP(3),
ADD COLUMN "nextFollowUpNote" TEXT;

-- AlterTable
ALTER TABLE "SocialComment" ADD COLUMN "privateRepliedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "QuickReply" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QuickReply_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Lead_nextFollowUpAt_idx" ON "Lead"("nextFollowUpAt");

-- CreateIndex
CREATE INDEX "Order_nextFollowUpAt_idx" ON "Order"("nextFollowUpAt");
