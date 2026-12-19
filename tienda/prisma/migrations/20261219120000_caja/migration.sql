-- Caja de los socios: socios en usuarios, movimientos y ventas descartadas.
ALTER TABLE "User" ADD COLUMN "isPartner" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "User" ADD COLUMN "partnerShare" DECIMAL(5,2) NOT NULL DEFAULT 0;
ALTER TABLE "Order" ADD COLUMN "cashDismissedAt" TIMESTAMP(3);

CREATE TYPE "CashType" AS ENUM ('GASTO', 'INGRESO', 'APORTE', 'RETIRO');

CREATE TABLE "CashEntry" (
    "id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "type" "CashType" NOT NULL,
    "concept" TEXT NOT NULL,
    "category" TEXT,
    "amount" DECIMAL(14,2) NOT NULL,
    "currency" TEXT NOT NULL,
    "rate" DECIMAL(12,2),
    "usd" DECIMAL(14,2) NOT NULL,
    "partnerId" TEXT,
    "orderId" TEXT,
    "note" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CashEntry_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CashEntry_orderId_key" ON "CashEntry"("orderId");
CREATE INDEX "CashEntry_date_idx" ON "CashEntry"("date");
CREATE INDEX "CashEntry_partnerId_idx" ON "CashEntry"("partnerId");

ALTER TABLE "CashEntry" ADD CONSTRAINT "CashEntry_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CashEntry" ADD CONSTRAINT "CashEntry_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "CashEntry" ADD CONSTRAINT "CashEntry_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
