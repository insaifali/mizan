import "server-only";
import { DeleteObjectsCommand, ListObjectsV2Command } from "@aws-sdk/client-s3";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { graceDays } from "@/lib/business/retention";
import { prisma } from "@/lib/db";
import { attachmentStorage } from "./attachment-storage";
import { lockOrganisation } from "./organisation-row-lock";
import { configuredRetentionDays } from "./retention";

export async function purgeExpiredOrganisations(now = new Date()) {
  const days = configuredRetentionDays();
  const url = process.env.BUSINESS_PURGE_DATABASE_URL;
  if (days === null || !url) return { enabled: false, purged: 0, failed: 0 };
  const cutoff = new Date(now.getTime() - (graceDays + days) * 86_400_000);
  const eligible = { deletionRequestedAt: { lte: cutoff }, retentionHold: false };
  const candidates = await prisma.organisation.findMany({
    where: eligible,
    orderBy: [{ deletionRequestedAt: "asc" }, { id: "asc" }],
    take: 10,
    select: { id: true },
  });
  const maintenance = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  const counts = { enabled: true, purged: 0, failed: 0 };

  try {
    for (const { id: organisationId } of candidates) {
      try {
        const claimed = await maintenance.organisation.updateMany({
          where: { id: organisationId, ...eligible, purgeStartedAt: null },
          data: { purgeStartedAt: now },
        });
        const where = { id: organisationId, ...eligible, purgeStartedAt: { not: null } };
        if (
          !claimed.count &&
          !(await maintenance.organisation.findFirst({ where, select: { id: true } }))
        )
          continue;
        const scope = { organisationId };
        const storage = attachmentStorage();
        if (!storage && (await maintenance.attachment.count({ where: scope }))) {
          throw new Error("Attachment storage is missing.");
        }
        if (storage) {
          for (const prefix of [`documents/${organisationId}/`, `pending/${organisationId}/`]) {
            // Re-list the first batch after deleting it. Each run gets a bounded amount of work.
            let empty = false;
            for (let batch = 0; batch < 10; batch++) {
              if (!(await maintenance.organisation.findFirst({ where, select: { id: true } })))
                break;
              const result = await storage.client.send(
                new ListObjectsV2Command({
                  Bucket: storage.bucket,
                  Prefix: prefix,
                  MaxKeys: 1000,
                }),
              );
              const keys =
                result.Contents?.map(({ Key }) => Key).filter((key): key is string =>
                  Boolean(key),
                ) ?? [];
              if (!keys.length) {
                empty = true;
                break;
              }
              if (!keys.every((key) => key.startsWith(prefix)))
                throw new Error("Unexpected object key.");
              const deleted = await storage.client.send(
                new DeleteObjectsCommand({
                  Bucket: storage.bucket,
                  Delete: { Objects: keys.map((Key) => ({ Key })), Quiet: true },
                }),
              );
              if (deleted.Errors?.length) throw new Error("Object cleanup failed.");
            }
            if (!empty) throw new Error("Object cleanup is incomplete.");
          }
        }

        const removed = await maintenance.$transaction(
          async (tx) => {
            await lockOrganisation(tx, organisationId);
            if (!(await tx.organisation.findFirst({ where, select: { id: true } }))) return false;
            await tx.attachment.deleteMany({ where: scope });
            await tx.whtEntry.deleteMany({ where: scope });
            await tx.orgTaxPayment.deleteMany({ where: scope });
            await tx.citAdjustment.deleteMany({ where: scope });
            await tx.salesLine.deleteMany({ where: scope });
            await tx.purchaseLine.deleteMany({ where: scope });
            await tx.salesInvoice.updateMany({
              where: { ...scope, originalInvoiceId: { not: null } },
              data: { originalInvoiceId: null },
            });
            await tx.purchaseInvoice.updateMany({
              where: { ...scope, originalInvoiceId: { not: null } },
              data: { originalInvoiceId: null },
            });
            await tx.salesInvoice.deleteMany({ where: scope });
            await tx.purchaseInvoice.deleteMany({ where: scope });
            await tx.taxPeriod.deleteMany({ where: scope });
            await tx.party.deleteMany({ where: scope });
            await tx.expense.deleteMany({ where: scope });
            await tx.fixedAsset.deleteMany({ where: scope });
            await tx.taxRuleSet.deleteMany({ where: scope });
            await tx.auditLog.deleteMany({ where: scope });
            await tx.operationLimit.deleteMany({ where: { scope: organisationId } });
            await tx.user.updateMany({
              where: { defaultWorkspace: organisationId },
              data: { defaultWorkspace: null },
            });
            await tx.organisation.delete({ where: { id: organisationId } });
            return true;
          },
          { timeout: 30_000 },
        );
        if (removed) counts.purged++;
      } catch {
        counts.failed++;
      }
    }
  } finally {
    await maintenance.$disconnect();
  }
  return counts;
}
