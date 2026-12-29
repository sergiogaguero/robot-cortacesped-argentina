-- CreateEnum
CREATE TYPE "FilterState" AS ENUM ('SIGUE', 'PASA', 'CIERRA');

-- CreateEnum
CREATE TYPE "FilterResult" AS ENUM ('SIN_CAMBIOS', 'EDITADA', 'DESCARTADA', 'OTRA');

-- CreateTable
CREATE TABLE "FilterRun" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "messageId" TEXT NOT NULL,
    "state" "FilterState",
    "failed" BOOLEAN NOT NULL DEFAULT false,
    "reason" TEXT NOT NULL,
    "proposed" TEXT,
    "m2" INTEGER,
    "zone" TEXT,
    "model" TEXT,
    "price" DECIMAL(12,2),
    "result" "FilterResult",
    "sent" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FilterRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "FilterRun_messageId_key" ON "FilterRun"("messageId");

-- CreateIndex
CREATE INDEX "FilterRun_conversationId_createdAt_idx" ON "FilterRun"("conversationId", "createdAt");

-- CreateIndex
CREATE INDEX "FilterRun_createdAt_idx" ON "FilterRun"("createdAt");

-- AddForeignKey
ALTER TABLE "FilterRun" ADD CONSTRAINT "FilterRun_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "SocialConversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

