BEGIN;

-- DropIndex
DROP INDEX "MetalPrice_date_metal_currency_key";

-- AlterTable
ALTER TABLE "MetalPrice" ADD COLUMN     "userId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "MetalPrice_userId_currency_metal_date_key" ON "MetalPrice"("userId", "currency", "metal", "date");

-- AddForeignKey
ALTER TABLE "MetalPrice" ADD CONSTRAINT "MetalPrice_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
