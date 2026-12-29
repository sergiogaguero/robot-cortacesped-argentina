-- Lista "Para atender": estado de cada charla, quién la tomó y plazo de respuesta de quienes llegan por un anuncio.
CREATE TYPE "SocialStage" AS ENUM ('NONE', 'BOT', 'ATTENTION', 'PRICE_ONLY');
CREATE TYPE "AttentionPriority" AS ENUM ('HIGH', 'MEDIUM');

ALTER TABLE "SocialConversation"
  ADD COLUMN "stage" "SocialStage" NOT NULL DEFAULT 'NONE',
  ADD COLUMN "attentionPriority" "AttentionPriority",
  ADD COLUMN "attentionReason" TEXT,
  ADD COLUMN "attentionAt" TIMESTAMP(3),
  ADD COLUMN "attentionAuto" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "resolvedAt" TIMESTAMP(3),
  ADD COLUMN "claimedById" TEXT,
  ADD COLUMN "claimedAt" TIMESTAMP(3),
  ADD COLUMN "reminders" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "adWindowUntil" TIMESTAMP(3);

CREATE INDEX "SocialConversation_stage_attentionAt_idx" ON "SocialConversation"("stage", "attentionAt");

ALTER TABLE "SocialConversation" ADD CONSTRAINT "SocialConversation_claimedById_fkey" FOREIGN KEY ("claimedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
