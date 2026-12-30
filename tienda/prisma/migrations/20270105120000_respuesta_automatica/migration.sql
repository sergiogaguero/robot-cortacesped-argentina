-- AlterEnum
ALTER TYPE "FilterResult" ADD VALUE 'AUTOMATICA';

-- AlterTable
ALTER TABLE "SocialConversation" ADD COLUMN     "aiFrom" TIMESTAMP(3),
ADD COLUMN     "aiOff" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "aiPendingAt" TIMESTAMP(3),
ADD COLUMN     "quotedAt" TIMESTAMP(3),
ADD COLUMN     "remindedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "SocialMessage" ADD COLUMN     "answersUntil" TIMESTAMP(3),
ADD COLUMN     "byAi" BOOLEAN NOT NULL DEFAULT false;
