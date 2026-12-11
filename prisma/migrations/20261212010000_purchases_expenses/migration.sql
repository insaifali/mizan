-- AlterTable
ALTER TABLE "PurchaseInvoice" ADD COLUMN     "originalInvoiceId" TEXT,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "voidReason" TEXT;

-- AlterTable
ALTER TABLE "PurchaseLine" ADD COLUMN     "position" INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
CREATE INDEX "PurchaseInvoice_organisationId_originalInvoiceId_idx" ON "PurchaseInvoice"("organisationId", "originalInvoiceId");

-- CreateIndex
CREATE INDEX "PurchaseInvoice_organisationId_partyId_supplierInvoiceNo_idx" ON "PurchaseInvoice"("organisationId", "partyId", "supplierInvoiceNo");

-- AddForeignKey
ALTER TABLE "PurchaseInvoice" ADD CONSTRAINT "PurchaseInvoice_organisationId_originalInvoiceId_fkey" FOREIGN KEY ("organisationId", "originalInvoiceId") REFERENCES "PurchaseInvoice"("organisationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
