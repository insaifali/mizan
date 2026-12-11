-- AlterTable
ALTER TABLE "Organisation" ADD COLUMN     "nextSalesNumber" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "SalesInvoice" ADD COLUMN     "originalInvoiceId" TEXT,
ADD COLUMN     "voidReason" TEXT;

-- AlterTable
ALTER TABLE "SalesLine" ADD COLUMN     "position" INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
CREATE INDEX "SalesInvoice_organisationId_originalInvoiceId_idx" ON "SalesInvoice"("organisationId", "originalInvoiceId");

-- AddForeignKey
ALTER TABLE "SalesInvoice" ADD CONSTRAINT "SalesInvoice_organisationId_originalInvoiceId_fkey" FOREIGN KEY ("organisationId", "originalInvoiceId") REFERENCES "SalesInvoice"("organisationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Preserve the numbering sequence if records already exist from data import or testing.
UPDATE "Organisation" AS org
SET "nextSalesNumber" = numbered."nextNumber"
FROM (
  SELECT "organisationId",
         (MAX(substring("number" FROM '[0-9]+$')::bigint) + 1)::integer AS "nextNumber"
  FROM "SalesInvoice"
  WHERE "number" ~ '^(INV|CN)-[0-9]{1,9}$'
  GROUP BY "organisationId"
) AS numbered
WHERE org.id = numbered."organisationId";
