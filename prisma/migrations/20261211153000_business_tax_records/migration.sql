-- CreateEnum
CREATE TYPE "TaxType" AS ENUM ('VAT', 'SSCL', 'WHT', 'CIT');

-- CreateEnum
CREATE TYPE "RuleStatus" AS ENUM ('ENACTED', 'PROPOSED', 'NEEDS_VERIFICATION');

-- CreateEnum
CREATE TYPE "VatTreatment" AS ENUM ('STANDARD', 'ZERO_RATED', 'EXEMPT', 'OUT_OF_SCOPE');

-- CreateEnum
CREATE TYPE "SsclActivity" AS ENUM ('IMPORT', 'MANUFACTURE', 'SERVICE', 'WHOLESALE_RETAIL', 'DISTRIBUTOR', 'EXEMPT', 'NOT_APPLICABLE');

-- CreateEnum
CREATE TYPE "InputVatStatus" AS ENUM ('CLAIMABLE', 'NOT_CLAIMABLE', 'APPORTION');

-- CreateEnum
CREATE TYPE "Deductibility" AS ENUM ('FULL', 'NONE', 'PARTIAL');

-- CreateEnum
CREATE TYPE "WhtDirection" AS ENUM ('DEDUCTED_BY_US', 'DEDUCTED_FROM_US');

-- CreateEnum
CREATE TYPE "PeriodStatus" AS ENUM ('OPEN', 'IN_REVIEW', 'REVIEWED', 'FILED', 'LOCKED');

-- CreateEnum
CREATE TYPE "DocStatus" AS ENUM ('DRAFT', 'POSTED', 'VOID');

-- CreateTable
CREATE TABLE "TaxRuleSet" (
    "id" TEXT NOT NULL,
    "organisationId" TEXT,
    "countryCode" TEXT NOT NULL,
    "taxType" "TaxType" NOT NULL,
    "code" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" "RuleStatus" NOT NULL,
    "effectiveFrom" DATE NOT NULL,
    "effectiveTo" DATE,
    "params" JSONB NOT NULL,
    "sourceUrl" TEXT,
    "sourceNote" TEXT,
    "verifiedBy" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TaxRuleSet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Party" (
    "id" TEXT NOT NULL,
    "organisationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isCustomer" BOOLEAN NOT NULL DEFAULT false,
    "isSupplier" BOOLEAN NOT NULL DEFAULT false,
    "tin" TEXT,
    "vatNumber" TEXT,
    "resident" BOOLEAN NOT NULL DEFAULT true,
    "isIndividual" BOOLEAN NOT NULL DEFAULT false,
    "email" TEXT,

    CONSTRAINT "Party_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalesInvoice" (
    "id" TEXT NOT NULL,
    "organisationId" TEXT NOT NULL,
    "partyId" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "issueDate" DATE NOT NULL,
    "status" "DocStatus" NOT NULL DEFAULT 'DRAFT',
    "isCreditNote" BOOLEAN NOT NULL DEFAULT false,
    "pricesIncludeVat" BOOLEAN NOT NULL DEFAULT false,
    "netTotal" DECIMAL(16,2) NOT NULL,
    "vatTotal" DECIMAL(16,2) NOT NULL,
    "grossTotal" DECIMAL(16,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SalesInvoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalesLine" (
    "organisationId" TEXT NOT NULL,
    "id" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "quantity" DECIMAL(14,3) NOT NULL,
    "unitPrice" DECIMAL(16,2) NOT NULL,
    "net" DECIMAL(16,2) NOT NULL,
    "vatTreatment" "VatTreatment" NOT NULL,
    "vatRate" DECIMAL(7,4) NOT NULL,
    "vat" DECIMAL(16,2) NOT NULL,
    "ssclActivity" "SsclActivity" NOT NULL,
    "ruleSetIds" TEXT[],

    CONSTRAINT "SalesLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PurchaseInvoice" (
    "id" TEXT NOT NULL,
    "organisationId" TEXT NOT NULL,
    "partyId" TEXT NOT NULL,
    "supplierInvoiceNo" TEXT NOT NULL,
    "invoiceDate" DATE NOT NULL,
    "isImport" BOOLEAN NOT NULL DEFAULT false,
    "customsDeclDate" DATE,
    "status" "DocStatus" NOT NULL DEFAULT 'DRAFT',
    "isDebitNote" BOOLEAN NOT NULL DEFAULT false,
    "netTotal" DECIMAL(16,2) NOT NULL,
    "vatTotal" DECIMAL(16,2) NOT NULL,
    "grossTotal" DECIMAL(16,2) NOT NULL,
    "claimedInPeriodId" TEXT,

    CONSTRAINT "PurchaseInvoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PurchaseLine" (
    "organisationId" TEXT NOT NULL,
    "id" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "net" DECIMAL(16,2) NOT NULL,
    "vat" DECIMAL(16,2) NOT NULL,
    "inputVatStatus" "InputVatStatus" NOT NULL,
    "isCapitalAsset" BOOLEAN NOT NULL DEFAULT false,
    "deductibility" "Deductibility" NOT NULL DEFAULT 'FULL',
    "deductiblePct" DECIMAL(5,2),

    CONSTRAINT "PurchaseLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Expense" (
    "id" TEXT NOT NULL,
    "organisationId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "category" TEXT NOT NULL,
    "description" TEXT,
    "amount" DECIMAL(16,2) NOT NULL,
    "deductibility" "Deductibility" NOT NULL DEFAULT 'FULL',
    "deductiblePct" DECIMAL(5,2),

    CONSTRAINT "Expense_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FixedAsset" (
    "id" TEXT NOT NULL,
    "organisationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "assetClass" TEXT NOT NULL,
    "cost" DECIMAL(16,2) NOT NULL,
    "dateInUse" DATE NOT NULL,
    "disposedOn" DATE,
    "disposalProceeds" DECIMAL(16,2),

    CONSTRAINT "FixedAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WhtEntry" (
    "id" TEXT NOT NULL,
    "organisationId" TEXT NOT NULL,
    "direction" "WhtDirection" NOT NULL,
    "partyId" TEXT NOT NULL,
    "paymentDate" DATE NOT NULL,
    "category" TEXT NOT NULL,
    "gross" DECIMAL(16,2) NOT NULL,
    "rate" DECIMAL(7,4) NOT NULL,
    "wht" DECIMAL(16,2) NOT NULL,
    "net" DECIMAL(16,2) NOT NULL,
    "certificateNo" TEXT,
    "ruleSetId" TEXT NOT NULL,
    "remittedInPaymentId" TEXT,

    CONSTRAINT "WhtEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaxPeriod" (
    "id" TEXT NOT NULL,
    "organisationId" TEXT NOT NULL,
    "taxType" "TaxType" NOT NULL,
    "periodStart" DATE NOT NULL,
    "periodEnd" DATE NOT NULL,
    "label" TEXT NOT NULL,
    "status" "PeriodStatus" NOT NULL DEFAULT 'OPEN',
    "computation" JSONB,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "filedAt" TIMESTAMP(3),
    "filingRef" TEXT,

    CONSTRAINT "TaxPeriod_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrgTaxPayment" (
    "id" TEXT NOT NULL,
    "organisationId" TEXT NOT NULL,
    "taxType" "TaxType" NOT NULL,
    "periodId" TEXT,
    "paidOn" DATE NOT NULL,
    "amount" DECIMAL(16,2) NOT NULL,
    "reference" TEXT,
    "note" TEXT,

    CONSTRAINT "OrgTaxPayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CitAdjustment" (
    "id" TEXT NOT NULL,
    "organisationId" TEXT NOT NULL,
    "periodId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "amount" DECIMAL(16,2) NOT NULL,

    CONSTRAINT "CitAdjustment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Attachment" (
    "id" TEXT NOT NULL,
    "organisationId" TEXT NOT NULL,
    "ownerType" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "uploadedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Attachment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TaxRuleSet_taxType_effectiveFrom_idx" ON "TaxRuleSet"("taxType", "effectiveFrom");

-- CreateIndex
CREATE INDEX "TaxRuleSet_organisationId_idx" ON "TaxRuleSet"("organisationId");

-- CreateIndex
CREATE UNIQUE INDEX "TaxRuleSet_countryCode_code_version_organisationId_key" ON "TaxRuleSet"("countryCode", "code", "version", "organisationId");

-- CreateIndex
CREATE INDEX "Party_organisationId_idx" ON "Party"("organisationId");

-- CreateIndex
CREATE UNIQUE INDEX "Party_organisationId_id_key" ON "Party"("organisationId", "id");

-- CreateIndex
CREATE INDEX "SalesInvoice_organisationId_issueDate_idx" ON "SalesInvoice"("organisationId", "issueDate");

-- CreateIndex
CREATE INDEX "SalesInvoice_organisationId_partyId_idx" ON "SalesInvoice"("organisationId", "partyId");

-- CreateIndex
CREATE UNIQUE INDEX "SalesInvoice_organisationId_number_key" ON "SalesInvoice"("organisationId", "number");

-- CreateIndex
CREATE UNIQUE INDEX "SalesInvoice_organisationId_id_key" ON "SalesInvoice"("organisationId", "id");

-- CreateIndex
CREATE INDEX "SalesLine_organisationId_invoiceId_idx" ON "SalesLine"("organisationId", "invoiceId");

-- CreateIndex
CREATE INDEX "PurchaseInvoice_organisationId_invoiceDate_idx" ON "PurchaseInvoice"("organisationId", "invoiceDate");

-- CreateIndex
CREATE INDEX "PurchaseInvoice_organisationId_partyId_idx" ON "PurchaseInvoice"("organisationId", "partyId");

-- CreateIndex
CREATE INDEX "PurchaseInvoice_organisationId_claimedInPeriodId_idx" ON "PurchaseInvoice"("organisationId", "claimedInPeriodId");

-- CreateIndex
CREATE UNIQUE INDEX "PurchaseInvoice_organisationId_id_key" ON "PurchaseInvoice"("organisationId", "id");

-- CreateIndex
CREATE INDEX "PurchaseLine_organisationId_invoiceId_idx" ON "PurchaseLine"("organisationId", "invoiceId");

-- CreateIndex
CREATE INDEX "Expense_organisationId_date_idx" ON "Expense"("organisationId", "date");

-- CreateIndex
CREATE INDEX "FixedAsset_organisationId_idx" ON "FixedAsset"("organisationId");

-- CreateIndex
CREATE INDEX "WhtEntry_organisationId_paymentDate_idx" ON "WhtEntry"("organisationId", "paymentDate");

-- CreateIndex
CREATE INDEX "WhtEntry_organisationId_partyId_idx" ON "WhtEntry"("organisationId", "partyId");

-- CreateIndex
CREATE INDEX "WhtEntry_organisationId_remittedInPaymentId_idx" ON "WhtEntry"("organisationId", "remittedInPaymentId");

-- CreateIndex
CREATE UNIQUE INDEX "TaxPeriod_organisationId_taxType_periodStart_key" ON "TaxPeriod"("organisationId", "taxType", "periodStart");

-- CreateIndex
CREATE UNIQUE INDEX "TaxPeriod_organisationId_id_key" ON "TaxPeriod"("organisationId", "id");

-- CreateIndex
CREATE INDEX "OrgTaxPayment_organisationId_periodId_idx" ON "OrgTaxPayment"("organisationId", "periodId");

-- CreateIndex
CREATE UNIQUE INDEX "OrgTaxPayment_organisationId_id_key" ON "OrgTaxPayment"("organisationId", "id");

-- CreateIndex
CREATE INDEX "CitAdjustment_organisationId_periodId_idx" ON "CitAdjustment"("organisationId", "periodId");

-- CreateIndex
CREATE INDEX "Attachment_organisationId_ownerType_ownerId_idx" ON "Attachment"("organisationId", "ownerType", "ownerId");

-- AddForeignKey
ALTER TABLE "TaxRuleSet" ADD CONSTRAINT "TaxRuleSet_organisationId_fkey" FOREIGN KEY ("organisationId") REFERENCES "Organisation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Party" ADD CONSTRAINT "Party_organisationId_fkey" FOREIGN KEY ("organisationId") REFERENCES "Organisation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesInvoice" ADD CONSTRAINT "SalesInvoice_organisationId_fkey" FOREIGN KEY ("organisationId") REFERENCES "Organisation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesInvoice" ADD CONSTRAINT "SalesInvoice_organisationId_partyId_fkey" FOREIGN KEY ("organisationId", "partyId") REFERENCES "Party"("organisationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesLine" ADD CONSTRAINT "SalesLine_organisationId_fkey" FOREIGN KEY ("organisationId") REFERENCES "Organisation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesLine" ADD CONSTRAINT "SalesLine_organisationId_invoiceId_fkey" FOREIGN KEY ("organisationId", "invoiceId") REFERENCES "SalesInvoice"("organisationId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseInvoice" ADD CONSTRAINT "PurchaseInvoice_organisationId_fkey" FOREIGN KEY ("organisationId") REFERENCES "Organisation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseInvoice" ADD CONSTRAINT "PurchaseInvoice_organisationId_partyId_fkey" FOREIGN KEY ("organisationId", "partyId") REFERENCES "Party"("organisationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseInvoice" ADD CONSTRAINT "PurchaseInvoice_organisationId_claimedInPeriodId_fkey" FOREIGN KEY ("organisationId", "claimedInPeriodId") REFERENCES "TaxPeriod"("organisationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseLine" ADD CONSTRAINT "PurchaseLine_organisationId_fkey" FOREIGN KEY ("organisationId") REFERENCES "Organisation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseLine" ADD CONSTRAINT "PurchaseLine_organisationId_invoiceId_fkey" FOREIGN KEY ("organisationId", "invoiceId") REFERENCES "PurchaseInvoice"("organisationId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_organisationId_fkey" FOREIGN KEY ("organisationId") REFERENCES "Organisation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FixedAsset" ADD CONSTRAINT "FixedAsset_organisationId_fkey" FOREIGN KEY ("organisationId") REFERENCES "Organisation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhtEntry" ADD CONSTRAINT "WhtEntry_organisationId_fkey" FOREIGN KEY ("organisationId") REFERENCES "Organisation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhtEntry" ADD CONSTRAINT "WhtEntry_organisationId_partyId_fkey" FOREIGN KEY ("organisationId", "partyId") REFERENCES "Party"("organisationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhtEntry" ADD CONSTRAINT "WhtEntry_organisationId_remittedInPaymentId_fkey" FOREIGN KEY ("organisationId", "remittedInPaymentId") REFERENCES "OrgTaxPayment"("organisationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhtEntry" ADD CONSTRAINT "WhtEntry_ruleSetId_fkey" FOREIGN KEY ("ruleSetId") REFERENCES "TaxRuleSet"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaxPeriod" ADD CONSTRAINT "TaxPeriod_organisationId_fkey" FOREIGN KEY ("organisationId") REFERENCES "Organisation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrgTaxPayment" ADD CONSTRAINT "OrgTaxPayment_organisationId_fkey" FOREIGN KEY ("organisationId") REFERENCES "Organisation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrgTaxPayment" ADD CONSTRAINT "OrgTaxPayment_organisationId_periodId_fkey" FOREIGN KEY ("organisationId", "periodId") REFERENCES "TaxPeriod"("organisationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CitAdjustment" ADD CONSTRAINT "CitAdjustment_organisationId_fkey" FOREIGN KEY ("organisationId") REFERENCES "Organisation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CitAdjustment" ADD CONSTRAINT "CitAdjustment_organisationId_periodId_fkey" FOREIGN KEY ("organisationId", "periodId") REFERENCES "TaxPeriod"("organisationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attachment" ADD CONSTRAINT "Attachment_organisationId_fkey" FOREIGN KEY ("organisationId") REFERENCES "Organisation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- PostgreSQL otherwise permits more than one global row because NULLs are distinct.
CREATE UNIQUE INDEX "TaxRuleSet_global_version_key"
ON "TaxRuleSet" ("countryCode", "code", "version")
WHERE "organisationId" IS NULL;

ALTER TABLE "TaxRuleSet"
ADD CONSTRAINT "TaxRuleSet_enacted_source_check"
CHECK (
    "status" <> 'ENACTED'
    OR (NULLIF(btrim("sourceUrl"), '') IS NOT NULL
        AND NULLIF(btrim("sourceNote"), '') IS NOT NULL
        AND jsonb_typeof("params") = 'object'
        AND "params" <> '{}'::jsonb)
);

ALTER TABLE "TaxRuleSet"
ADD CONSTRAINT "TaxRuleSet_effective_dates_check"
CHECK ("effectiveTo" IS NULL OR "effectiveTo" >= "effectiveFrom");
