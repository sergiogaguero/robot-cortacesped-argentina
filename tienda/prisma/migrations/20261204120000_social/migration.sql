-- AlterEnum
ALTER TYPE "LeadSource" ADD VALUE 'FACEBOOK';

-- CreateEnum
CREATE TYPE "SocialPlatform" AS ENUM ('INSTAGRAM', 'FACEBOOK');

-- CreateEnum
CREATE TYPE "SocialDirection" AS ENUM ('INBOUND', 'OUTBOUND');

-- CreateTable
CREATE TABLE "SocialConversation" (
    "id" TEXT NOT NULL,
    "platform" "SocialPlatform" NOT NULL,
    "participantId" TEXT NOT NULL,
    "participantName" TEXT,
    "participantUsername" TEXT,
    "lastMessageAt" TIMESTAMP(3) NOT NULL,
    "lastMessagePreview" TEXT,
    "lastInboundAt" TIMESTAMP(3),
    "unread" INTEGER NOT NULL DEFAULT 0,
    "leadId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SocialConversation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SocialMessage" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "direction" "SocialDirection" NOT NULL,
    "externalId" TEXT,
    "text" TEXT,
    "attachments" JSONB,
    "sentById" TEXT,
    "sentByName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SocialMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SocialComment" (
    "id" TEXT NOT NULL,
    "platform" "SocialPlatform" NOT NULL,
    "externalId" TEXT NOT NULL,
    "mediaId" TEXT,
    "mediaPermalink" TEXT,
    "mediaCaption" TEXT,
    "parentExternalId" TEXT,
    "authorId" TEXT,
    "authorName" TEXT,
    "text" TEXT,
    "isOwn" BOOLEAN NOT NULL DEFAULT false,
    "handled" BOOLEAN NOT NULL DEFAULT false,
    "repliedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SocialComment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SocialDailyMetric" (
    "id" TEXT NOT NULL,
    "platform" "SocialPlatform" NOT NULL,
    "date" DATE NOT NULL,
    "followers" INTEGER,
    "reach" INTEGER,
    "views" INTEGER,
    "profileViews" INTEGER,
    "accountsEngaged" INTEGER,
    "interactions" INTEGER,
    "websiteClicks" INTEGER,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SocialDailyMetric_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SocialPost" (
    "id" TEXT NOT NULL,
    "platform" "SocialPlatform" NOT NULL,
    "externalId" TEXT NOT NULL,
    "type" TEXT,
    "caption" TEXT,
    "permalink" TEXT,
    "thumbnailUrl" TEXT,
    "publishedAt" TIMESTAMP(3) NOT NULL,
    "likes" INTEGER NOT NULL DEFAULT 0,
    "comments" INTEGER NOT NULL DEFAULT 0,
    "saves" INTEGER,
    "shares" INTEGER,
    "reach" INTEGER,
    "views" INTEGER,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SocialPost_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SocialConversation_leadId_key" ON "SocialConversation"("leadId");

-- CreateIndex
CREATE INDEX "SocialConversation_lastMessageAt_idx" ON "SocialConversation"("lastMessageAt");

-- CreateIndex
CREATE UNIQUE INDEX "SocialConversation_platform_participantId_key" ON "SocialConversation"("platform", "participantId");

-- CreateIndex
CREATE UNIQUE INDEX "SocialMessage_externalId_key" ON "SocialMessage"("externalId");

-- CreateIndex
CREATE INDEX "SocialMessage_conversationId_createdAt_idx" ON "SocialMessage"("conversationId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "SocialComment_externalId_key" ON "SocialComment"("externalId");

-- CreateIndex
CREATE INDEX "SocialComment_handled_createdAt_idx" ON "SocialComment"("handled", "createdAt");

-- CreateIndex
CREATE INDEX "SocialComment_parentExternalId_idx" ON "SocialComment"("parentExternalId");

-- CreateIndex
CREATE UNIQUE INDEX "SocialDailyMetric_platform_date_key" ON "SocialDailyMetric"("platform", "date");

-- CreateIndex
CREATE UNIQUE INDEX "SocialPost_externalId_key" ON "SocialPost"("externalId");

-- CreateIndex
CREATE INDEX "SocialPost_publishedAt_idx" ON "SocialPost"("publishedAt");

-- AddForeignKey
ALTER TABLE "SocialConversation" ADD CONSTRAINT "SocialConversation_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialMessage" ADD CONSTRAINT "SocialMessage_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "SocialConversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
