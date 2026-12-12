"use server";

import { revalidatePath } from "next/cache";
import type { Prisma } from "@/generated/prisma/client";
import { DOCUMENT_WRITERS, type SalesFormState } from "@/lib/business/sales";
import { expenseSchema, purchaseSchema, spendingTransition } from "@/lib/business/spending";
import { prisma } from "@/lib/db";
import { sumPurchaseDocument } from "@/lib/engines/business/purchases";
import { writeAudit } from "@/server/audit";
import { requireMembership, requireUser } from "@/server/auth";
import { readDocumentForm } from "./document-form";
import { lockForRoles } from "./organisation-lock";
import { assertOpenPeriods, BusinessDocumentError } from "./period-lock";

const purchaseFields = {
  id: true,
  status: true,
  updatedAt: true,
  invoiceDate: true,
  customsDeclDate: true,
  claimedInPeriodId: true,
  originalInvoiceId: true,
  partyId: true,
  isDebitNote: true,
} as const;
const expenseFields = { id: true, status: true, updatedAt: true, date: true } as const;
const utc = (date: string) => new Date(`${date}T00:00:00Z`);
type Kind = "purchases" | "expenses";

async function mutate(
  slug: string,
  kind: Kind,
  work: (tx: Prisma.TransactionClient, org: string, user: string) => Promise<void>,
): Promise<SalesFormState> {
  const { organisationId } = await requireMembership(slug, DOCUMENT_WRITERS);
  const { id: userId } = await requireUser();
  try {
    await prisma.$transaction(async (tx) => {
      await lockForRoles(tx, organisationId, userId, DOCUMENT_WRITERS);
      await work(tx, organisationId, userId);
    });
  } catch (error) {
    if (error instanceof BusinessDocumentError) return { error: error.message };
    throw error;
  }
  revalidatePath(`/b/${slug}/${kind}`);
  revalidatePath(`/b/${slug}/audit`);
  return { success: true };
}

function editable<T extends { updatedAt: Date; status: string }>(
  row: T | null,
  version?: string,
): T {
  if (!row) throw new BusinessDocumentError("Document unavailable.");
  if (row.updatedAt.toISOString() !== version)
    throw new BusinessDocumentError("This document changed. Reopen it and try again.");
  if (row.status === "VOID") throw new BusinessDocumentError("Voided documents cannot be changed.");
  return row;
}

async function purchaseEditable(
  tx: Prisma.TransactionClient,
  organisationId: string,
  row: Pick<
    Prisma.PurchaseInvoiceGetPayload<{ select: typeof purchaseFields }>,
    "id" | "claimedInPeriodId" | "isDebitNote"
  >,
) {
  if (row.claimedInPeriodId)
    throw new BusinessDocumentError(
      "This document has a VAT claim. Release the claim before changing it.",
    );
  if (
    !row.isDebitNote &&
    (await tx.purchaseInvoice.findFirst({
      where: { organisationId, originalInvoiceId: row.id, status: { not: "VOID" } },
      select: { id: true },
    }))
  )
    throw new BusinessDocumentError("This invoice has an active debit note.");
}

export async function savePurchase(slug: string, form: FormData) {
  return mutate(slug, "purchases", async (tx, organisationId, actorUserId) => {
    const parsed = purchaseSchema.safeParse(readDocumentForm(form));
    if (!parsed.success) throw new BusinessDocumentError(parsed.error.issues[0].message);
    const { id, updatedAt, invoiceDate, customsDeclDate, lines, originalInvoiceId, ...fields } =
      parsed.data;
    const invoice = utc(invoiceDate);
    const customs = fields.isImport && customsDeclDate ? utc(customsDeclDate) : null;
    const current = id
      ? editable(
          await tx.purchaseInvoice.findFirst({
            where: { id, organisationId },
            select: purchaseFields,
          }),
          updatedAt,
        )
      : null;
    if (current) {
      if (current.originalInvoiceId !== (originalInvoiceId ?? null))
        throw new BusinessDocumentError("The original invoice cannot be changed.");
      await purchaseEditable(tx, organisationId, current);
    }
    await assertOpenPeriods(
      tx,
      organisationId,
      [invoice, customs, current?.invoiceDate, current?.customsDeclDate].filter(
        (date): date is Date => Boolean(date),
      ),
      ["VAT", "CIT"],
      actorUserId,
      current?.status === "POSTED",
    );
    const supplier = await tx.party.findFirst({
      where: {
        id: fields.partyId,
        organisationId,
        ...(current?.partyId === fields.partyId || originalInvoiceId ? {} : { isSupplier: true }),
      },
      select: { id: true },
    });
    if (!supplier) throw new BusinessDocumentError("Choose a supplier from this workspace.");
    if (
      originalInvoiceId &&
      !(await tx.purchaseInvoice.findFirst({
        where: {
          id: originalInvoiceId,
          organisationId,
          status: "POSTED",
          isDebitNote: false,
          partyId: supplier.id,
          invoiceDate: { lte: invoice },
        },
        select: { id: true },
      }))
    )
      throw new BusinessDocumentError(
        "Choose a posted invoice from the same supplier dated on or before this debit note.",
      );
    if (
      await tx.purchaseInvoice.findFirst({
        where: {
          organisationId,
          partyId: supplier.id,
          supplierInvoiceNo: { equals: fields.supplierInvoiceNo, mode: "insensitive" },
          ...(id ? { id: { not: id } } : {}),
        },
        select: { id: true },
      })
    )
      throw new BusinessDocumentError("This supplier document number already exists.");
    const totals = sumPurchaseDocument(lines);
    if (totals.gross.isZero() || totals.gross.gte("100000000000000"))
      throw new BusinessDocumentError("The total must be positive and below the supported limit.");
    const data = {
      ...fields,
      invoiceDate: invoice,
      customsDeclDate: customs,
      netTotal: totals.net.toFixed(2),
      vatTotal: totals.vat.toFixed(2),
      grossTotal: totals.gross.toFixed(2),
    };
    const saved = current
      ? await tx.purchaseInvoice.update({
          where: { organisationId_id: { organisationId, id: current.id } },
          data,
          select: { id: true, status: true },
        })
      : await tx.purchaseInvoice.create({
          data: {
            ...data,
            organisationId,
            isDebitNote: Boolean(originalInvoiceId),
            originalInvoiceId,
          },
          select: { id: true, status: true },
        });
    if (current)
      await tx.purchaseLine.deleteMany({ where: { organisationId, invoiceId: saved.id } });
    await tx.purchaseLine.createMany({
      data: lines.map((line, position) => ({
        ...line,
        position,
        organisationId,
        invoiceId: saved.id,
        deductiblePct: line.deductibility === "PARTIAL" ? line.deductiblePct : null,
      })),
    });
    await writeAudit(tx, {
      organisationId,
      actorUserId,
      action: current ? "edit_purchase" : "create_purchase",
      entityType: "PurchaseInvoice",
      entityId: saved.id,
      before: current ? { status: current.status } : undefined,
      after: { status: saved.status },
    });
  });
}

export async function saveExpense(slug: string, form: FormData) {
  return mutate(slug, "expenses", async (tx, organisationId, actorUserId) => {
    const parsed = expenseSchema.safeParse(readDocumentForm(form));
    if (!parsed.success) throw new BusinessDocumentError(parsed.error.issues[0].message);
    const { id, updatedAt, date: dateString, deductiblePct, postNow, ...fields } = parsed.data;
    if (id && postNow) throw new BusinessDocumentError("Post an existing draft from its details.");
    const date = utc(dateString);
    const current = id
      ? editable(
          await tx.expense.findFirst({
            where: { organisationId, id },
            select: expenseFields,
          }),
          updatedAt,
        )
      : null;
    await assertOpenPeriods(
      tx,
      organisationId,
      current ? [date, current.date] : [date],
      ["CIT"],
      actorUserId,
      postNow || current?.status === "POSTED",
    );
    const data = {
      ...fields,
      date,
      deductiblePct: fields.deductibility === "PARTIAL" ? deductiblePct : null,
    };
    const saved = current
      ? await tx.expense.update({
          where: { id: current.id, organisationId },
          data,
          select: { id: true, status: true },
        })
      : await tx.expense.create({
          data: { ...data, organisationId, status: postNow ? "POSTED" : "DRAFT" },
          select: { id: true, status: true },
        });
    await writeAudit(tx, {
      organisationId,
      actorUserId,
      action: current ? "edit_expense" : "create_expense",
      entityType: "Expense",
      entityId: saved.id,
      before: current ? { status: current.status } : undefined,
      after: { status: saved.status },
    });
    if (postNow)
      await writeAudit(tx, {
        organisationId,
        actorUserId,
        action: "post_expense",
        entityType: "Expense",
        entityId: saved.id,
        after: { status: saved.status },
      });
  });
}

async function changeStatus(slug: string, kind: Kind, form: FormData) {
  return mutate(slug, kind, async (tx, organisationId, actorUserId) => {
    const result = spendingTransition.safeParse(readDocumentForm(form));
    if (!result.success) throw new BusinessDocumentError(result.error.issues[0].message);
    const { id, intent, updatedAt } = result.data;
    const where = { id, organisationId };
    const data = {
      status: intent === "post" ? ("POSTED" as const) : ("VOID" as const),
      voidReason: result.data.intent === "void" ? result.data.reason : null,
    };
    let previous;
    if (kind === "purchases") {
      const current = editable(
        await tx.purchaseInvoice.findFirst({ where, select: purchaseFields }),
        updatedAt,
      );
      previous = current.status;
      await assertOpenPeriods(
        tx,
        organisationId,
        current.customsDeclDate
          ? [current.invoiceDate, current.customsDeclDate]
          : [current.invoiceDate],
        ["VAT", "CIT"],
        actorUserId,
        intent === "post" || current.status === "POSTED",
      );
      await purchaseEditable(tx, organisationId, current);
      if (intent === "post") {
        if (
          current.originalInvoiceId &&
          !(await tx.purchaseInvoice.findFirst({
            where: {
              organisationId,
              id: current.originalInvoiceId,
              status: "POSTED",
              partyId: current.partyId,
            },
            select: { id: true },
          }))
        )
          throw new BusinessDocumentError("The original invoice is unavailable.");
        if (
          !(await tx.purchaseLine.findFirst({
            where: { organisationId, invoiceId: id },
            select: { id: true },
          }))
        ) {
          throw new BusinessDocumentError("Add at least one line before posting.");
        }
      }
      if (intent === "post" && previous !== "DRAFT")
        throw new BusinessDocumentError("Only drafts can be posted.");
      await tx.purchaseInvoice.update({ where, data, select: { id: true } });
    } else {
      const current = editable(
        await tx.expense.findFirst({ where, select: expenseFields }),
        updatedAt,
      );
      previous = current.status;
      await assertOpenPeriods(tx, organisationId, [current.date], ["CIT"], actorUserId);
      if (intent === "post" && previous !== "DRAFT")
        throw new BusinessDocumentError("Only drafts can be posted.");
      await tx.expense.update({ where, data, select: { id: true } });
    }
    await writeAudit(tx, {
      organisationId,
      actorUserId,
      action: `${intent}_${kind === "purchases" ? "purchase" : "expense"}`,
      entityType: kind === "purchases" ? "PurchaseInvoice" : "Expense",
      entityId: id,
      before: { status: previous },
      after: { status: data.status, reasonRecorded: Boolean(data.voidReason) },
    });
  });
}

export async function changePurchaseStatus(slug: string, form: FormData) {
  return changeStatus(slug, "purchases", form);
}
export async function changeExpenseStatus(slug: string, form: FormData) {
  return changeStatus(slug, "expenses", form);
}
