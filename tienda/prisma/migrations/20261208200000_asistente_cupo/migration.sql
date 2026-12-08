-- Cupo de preguntas al asistente por persona y por hora. Aparte de la conversación: borrarla no lo reinicia.
CREATE TABLE "AssistantQuota" (
    "userId" TEXT NOT NULL,
    "hour" TIMESTAMP(3) NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "AssistantQuota_pkey" PRIMARY KEY ("userId","hour")
);

ALTER TABLE "AssistantQuota" ADD CONSTRAINT "AssistantQuota_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
