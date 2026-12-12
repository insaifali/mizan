import "server-only";
import type { Prisma, TaxType } from "@/generated/prisma/client";
import type { AttachmentDocument } from "@/lib/business/attachments";
import { prisma } from "@/lib/db";

export async function attachmentOwnerDetails(
  organisationId: string,
  document: AttachmentDocument,
  db: Prisma.TransactionClient = prisma,
): Promise<{ label: string; date: Date; taxTypes: TaxType[] } | null> {
  const where = { organisationId, id: document.id };
  switch (document.kind) {
    case "sales": {
      const row = await db.salesInvoice.findFirst({
        where,
        select: { number: true, issueDate: true },
      });
      return row && { label: row.number, date: row.issueDate, taxTypes: ["VAT", "SSCL", "CIT"] };
    }
    case "purchases": {
      const row = await db.purchaseInvoice.findFirst({
        where,
        select: { supplierInvoiceNo: true, invoiceDate: true },
      });
      return (
        row && { label: row.supplierInvoiceNo, date: row.invoiceDate, taxTypes: ["VAT", "CIT"] }
      );
    }
    case "expenses": {
      const row = await db.expense.findFirst({ where, select: { category: true, date: true } });
      return row && { label: row.category, date: row.date, taxTypes: ["CIT"] };
    }
    case "payments": {
      const row = await db.whtEntry.findFirst({
        where,
        select: { certificateNo: true, paymentDate: true, direction: true },
      });
      return (
        row && {
          label: row.certificateNo || "Withholding record",
          date: row.paymentDate,
          taxTypes: row.direction === "DEDUCTED_BY_US" ? ["WHT"] : ["WHT", "CIT"],
        }
      );
    }
  }
}
