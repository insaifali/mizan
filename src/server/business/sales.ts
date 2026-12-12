"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import {
  DOCUMENT_WRITERS,
  recordId,
  salesSchema,
  type SalesInput,
  type SalesFormState,
} from "@/lib/business/sales";
import { prisma } from "@/lib/db";
import { computeSalesTotals } from "@/lib/engines/business/sales";
import { d } from "@/lib/money";
import { RuleNeedsVerification } from "@/lib/rules/errors";
import { writeAudit } from "@/server/audit";
import { requireMembership, requireUser } from "@/server/auth";
import { readDocumentForm } from "./document-form";
import { lockForRoles } from "./organisation-lock";
import { assertOpenPeriods, BusinessDocumentError } from "./period-lock";
import { getRule } from "./rules";

const saleFields = {
  id: true,
  number: true,
  partyId: true,
  originalInvoiceId: true,
  issueDate: true,
  status: true,
  pricesIncludeVat: true,
  updatedAt: true,
  grossTotal: true,
  vatTotal: true,
  netTotal: true,
  isCreditNote: true,
  voidReason: true,
} as const;
const dateOnly = (date: Date) => date.toISOString().slice(0, 10);
const saleAudit = (row: { issueDate: Date; status: string; partyId: string }) => ({
  issueDate: dateOnly(row.issueDate),
  status: row.status,
  partyId: row.partyId,
});

async function salesMutation(
  orgSlug: string,
  fn: (tx: Prisma.TransactionClient, orgId: string, actorId: string) => Promise<void>,
): Promise<SalesFormState> {
  const { organisationId } = await requireMembership(orgSlug, DOCUMENT_WRITERS);
  const { id: actorId } = await requireUser();
  try {
    await prisma.$transaction(async (tx) => {
      await lockForRoles(tx, organisationId, actorId, DOCUMENT_WRITERS);
      await fn(tx, organisationId, actorId);
    });
  } catch (error) {
    if (error instanceof BusinessDocumentError || error instanceof RuleNeedsVerification) {
      return { error: error.message };
    }
    throw error;
  }
  revalidatePath(`/b/${orgSlug}/sales`);
  revalidatePath(`/b/${orgSlug}/audit`);
  return { success: true };
}

async function checkedSale(
  tx: Prisma.TransactionClient,
  orgId: string,
  id: string,
  version: string | undefined,
) {
  const row = await tx.salesInvoice.findUnique({
    where: { organisationId_id: { organisationId: orgId, id } },
    select: saleFields,
  });
  if (!row) throw new BusinessDocumentError("Sales document unavailable.");
  if (row.updatedAt.toISOString() !== version)
    throw new BusinessDocumentError("This document changed. Reopen it and try again.");
  if (row.status === "VOID") throw new BusinessDocumentError("Voided documents cannot be changed.");
  return row;
}

async function verifyCredit(
  tx: Prisma.TransactionClient,
  organisationId: string,
  input: {
    originalId: string;
    creditId?: string;
    partyId: string;
    date: Date;
    gross: string;
    vat: string;
  },
) {
  const original = await tx.salesInvoice.findUnique({
    where: { organisationId_id: { organisationId, id: input.originalId } },
    select: {
      status: true,
      isCreditNote: true,
      partyId: true,
      issueDate: true,
      grossTotal: true,
      vatTotal: true,
    },
  });
  if (
    !original ||
    original.status !== "POSTED" ||
    original.isCreditNote ||
    original.partyId !== input.partyId ||
    input.date < original.issueDate
  ) {
    throw new BusinessDocumentError(
      "Choose a posted invoice for this customer and use its issue date or a later date.",
    );
  }
  const { _sum } = await tx.salesInvoice.aggregate({
    where: {
      organisationId,
      originalInvoiceId: input.originalId,
      status: "POSTED",
      ...(input.creditId ? { id: { not: input.creditId } } : {}),
    },
    _sum: { grossTotal: true, vatTotal: true },
  });
  if (
    d(input.gross)
      .plus(_sum.grossTotal?.toString() ?? "0")
      .abs()
      .gt(original.grossTotal.toString()) ||
    d(input.vat)
      .plus(_sum.vatTotal?.toString() ?? "0")
      .abs()
      .gt(original.vatTotal.toString())
  ) {
    throw new BusinessDocumentError(
      "The credit exceeds the original invoice’s remaining gross amount or VAT.",
    );
  }
}

async function assertNoActiveCredits(
  tx: Prisma.TransactionClient,
  organisationId: string,
  id: string,
) {
  if (
    await tx.salesInvoice.findFirst({
      where: { organisationId, originalInvoiceId: id, status: { not: "VOID" } },
      select: { id: true },
    })
  )
    throw new BusinessDocumentError("Void the linked credit notes before changing this invoice.");
}

async function invoiceValues(
  tx: Prisma.TransactionClient,
  orgSlug: string,
  lines: SalesInput["lines"],
  issueDate: string,
  includesVat: boolean,
  credit: boolean,
) {
  const rule = await getRule(orgSlug, "VAT", issueDate, "LK_VAT_STANDARD", tx);
  const result = computeSalesTotals(lines, rule.params, includesVat, credit);
  const amounts = [
    result.net,
    result.vat,
    result.gross,
    ...result.breakdown.flatMap((row) => [row.net, row.vat]),
  ];
  if (amounts.some((amount) => amount.abs().gte("100000000000000"))) {
    throw new BusinessDocumentError("A line or invoice total exceeds the supported amount.");
  }
  if (credit && result.gross.isZero())
    throw new BusinessDocumentError("A credit note must have a value greater than zero.");
  return {
    totals: {
      netTotal: result.net.toFixed(2),
      vatTotal: result.vat.toFixed(2),
      grossTotal: result.gross.toFixed(2),
    },
    lines: lines.map((line, position) => ({
      ...line,
      position,
      net: result.breakdown[position].net.toFixed(2),
      vat: result.breakdown[position].vat.toFixed(2),
      vatRate: result.breakdown[position].rate.toFixed(4),
      ruleSetIds: [rule.id],
    })),
  };
}

export async function saveSalesInvoice(orgSlug: string, form: FormData): Promise<SalesFormState> {
  return salesMutation(orgSlug, async (tx, organisationId, actorId) => {
    const parsed = salesSchema.safeParse(readDocumentForm(form));
    if (!parsed.success) throw new BusinessDocumentError(parsed.error.issues[0].message);
    const { id, updatedAt, partyId, issueDate, pricesIncludeVat, lines, originalInvoiceId } =
      parsed.data;
    const date = new Date(`${issueDate}T00:00:00Z`);
    const current = id ? await checkedSale(tx, organisationId, id, updatedAt) : null;
    if (current && current.originalInvoiceId !== (originalInvoiceId ?? null)) {
      throw new BusinessDocumentError(
        "The original invoice on a saved credit note cannot be changed.",
      );
    }
    await assertOpenPeriods(
      tx,
      organisationId,
      current ? [current.issueDate, date] : [date],
      ["VAT", "SSCL", "CIT"],
      actorId,
      current?.status === "POSTED",
    );
    const party = await tx.party.findFirst({
      where: {
        organisationId,
        id: partyId,
        ...(current?.partyId === partyId || originalInvoiceId ? {} : { isCustomer: true }),
      },
      select: { id: true },
    });
    if (!party) throw new BusinessDocumentError("Choose a customer from this workspace.");
    if (current && !current.isCreditNote)
      await assertNoActiveCredits(tx, organisationId, current.id);
    const values = await invoiceValues(
      tx,
      orgSlug,
      lines,
      issueDate,
      pricesIncludeVat,
      Boolean(originalInvoiceId),
    );
    if (originalInvoiceId)
      await verifyCredit(tx, organisationId, {
        originalId: originalInvoiceId,
        creditId: id,
        partyId,
        date,
        gross: values.totals.grossTotal,
        vat: values.totals.vatTotal,
      });
    const data = { partyId, issueDate: date, pricesIncludeVat, ...values.totals };
    let saved;
    if (current) {
      saved = await tx.salesInvoice.update({
        where: { organisationId_id: { organisationId, id: current.id } },
        data,
        select: saleFields,
      });
      await tx.salesLine.deleteMany({ where: { organisationId, invoiceId: current.id } });
    } else {
      const counter = await tx.organisation.update({
        where: { id: organisationId },
        data: { nextSalesNumber: { increment: 1 } },
        select: { nextSalesNumber: true },
      });
      const sequence = String(counter.nextSalesNumber - 1).padStart(6, "0");
      saved = await tx.salesInvoice.create({
        data: {
          ...data,
          organisationId,
          originalInvoiceId,
          isCreditNote: Boolean(originalInvoiceId),
          number: `${originalInvoiceId ? "CN" : "INV"}-${sequence}`,
        },
        select: saleFields,
      });
    }
    await tx.salesLine.createMany({
      data: values.lines.map((line) => ({ ...line, organisationId, invoiceId: saved.id })),
    });
    await writeAudit(tx, {
      organisationId,
      actorUserId: actorId,
      action: current ? "edit_sale" : "create_sale",
      entityType: "SalesInvoice",
      entityId: saved.id,
      before: current ? saleAudit(current) : undefined,
      after: saleAudit(saved),
    });
  });
}

export async function changeSalesStatus(orgSlug: string, form: FormData): Promise<SalesFormState> {
  return salesMutation(orgSlug, async (tx, organisationId, actorId) => {
    const parsed = z
      .discriminatedUnion("intent", [
        z.object({ id: recordId, updatedAt: z.iso.datetime(), intent: z.literal("post") }),
        z.object({
          id: recordId,
          updatedAt: z.iso.datetime(),
          intent: z.literal("void"),
          reason: z.string().trim().min(3, "Enter a reason for voiding this document.").max(300),
        }),
      ])
      .safeParse(readDocumentForm(form));
    if (!parsed.success) throw new BusinessDocumentError(parsed.error.issues[0].message);
    const { id, updatedAt, intent } = parsed.data;
    const current = await checkedSale(tx, organisationId, id, updatedAt);
    await assertOpenPeriods(
      tx,
      organisationId,
      [current.issueDate],
      ["VAT", "SSCL", "CIT"],
      actorId,
      intent === "post" || current.status === "POSTED",
    );
    let data: Prisma.SalesInvoiceUpdateInput;
    if (intent === "void") {
      await assertNoActiveCredits(tx, organisationId, id);
      data = { status: "VOID", voidReason: parsed.data.reason };
    } else {
      if (current.status !== "DRAFT")
        throw new BusinessDocumentError("Only draft documents can be posted.");
      const stored = await tx.salesLine.findMany({
        where: { organisationId, invoiceId: id },
        orderBy: [{ position: "asc" }, { id: "asc" }],
        select: {
          description: true,
          quantity: true,
          unitPrice: true,
          vatTreatment: true,
          ssclActivity: true,
        },
      });
      const lines = stored.map(({ quantity, unitPrice, ...line }) => ({
        ...line,
        quantity: quantity.toString(),
        unitPrice: unitPrice.toString(),
      }));
      const values = await invoiceValues(
        tx,
        orgSlug,
        lines,
        dateOnly(current.issueDate),
        current.pricesIncludeVat,
        current.isCreditNote,
      );
      if (current.originalInvoiceId)
        await verifyCredit(tx, organisationId, {
          originalId: current.originalInvoiceId,
          creditId: id,
          partyId: current.partyId,
          date: current.issueDate,
          gross: values.totals.grossTotal,
          vat: values.totals.vatTotal,
        });
      if (lines.length === 0) throw new BusinessDocumentError("Add a line before posting.");
      await tx.salesLine.deleteMany({ where: { organisationId, invoiceId: id } });
      await tx.salesLine.createMany({
        data: values.lines.map((line) => ({ ...line, organisationId, invoiceId: id })),
      });
      data = { ...values.totals, status: "POSTED" };
    }
    const saved = await tx.salesInvoice.update({
      where: { organisationId_id: { organisationId, id } },
      data,
      select: saleFields,
    });
    await writeAudit(tx, {
      organisationId,
      actorUserId: actorId,
      action: intent === "post" ? "post_sale" : "void_sale",
      entityType: "SalesInvoice",
      entityId: id,
      before: saleAudit(current),
      after: { ...saleAudit(saved), ...(saved.voidReason ? { reasonRecorded: true } : {}) },
    });
  });
}
