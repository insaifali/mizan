"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { DOCUMENT_WRITERS, recordId } from "@/lib/business/sales";
import {
  certificateReference,
  whtDate,
  whtMoney,
  whtPaymentInput,
  WHT_READ_ROLES,
  WHT_REMIT_ROLES,
  type WhtActionState,
} from "@/lib/business/wht";
import { prisma } from "@/lib/db";
import { vatPeriodFor } from "@/lib/engines/business/vat-periods";
import { whtPaymentTotal, whtReceiptAmounts } from "@/lib/engines/business/wht";
import { RuleNeedsVerification } from "@/lib/rules/errors";
import { writeAudit } from "@/server/audit";
import { requireMembership, requireUser } from "@/server/auth";
import { lockForRoles } from "./organisation-lock";
import { assertOpenPeriods, BusinessDocumentError } from "./period-lock";
import { parseWhtMonth, prepareOutgoingWht, utcWhtDate, whtRule } from "./wht-data";
import { vatToday } from "./vat";

function errorMessage(error: unknown) {
  if (error instanceof RuleNeedsVerification)
    return "A verified withholding rule is required for this date and category.";
  if (error instanceof BusinessDocumentError) return error.message;
  throw error;
}

export async function loadWhtCategories(slug: string, date: string) {
  await requireMembership(slug, WHT_READ_ROLES);
  if (!whtDate.safeParse(date).success || date > vatToday())
    return { error: "Choose a valid payment date up to today." };
  try {
    const rule = await whtRule(slug, date);
    return {
      categories: rule.params.categories.map(
        ({ key, label, residency, payeeType, monthlyThreshold, thresholdMethod }) => ({
          key,
          label,
          residency,
          payeeType,
          unavailable: Boolean(monthlyThreshold && !thresholdMethod),
        }),
      ),
      version: rule.version,
      sourceUrl: rule.sourceUrl,
    };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function previewWhtPayment(slug: string, input: unknown) {
  await requireMembership(slug, DOCUMENT_WRITERS);
  const parsed = whtPaymentInput.safeParse(input);
  if (!parsed.success || parsed.data.date > vatToday())
    return { error: "Choose a supplier, payment date, category and valid gross amount." };
  try {
    const { result, priorMonthlyGross, threshold } = await prepareOutgoingWht(slug, parsed.data);
    return {
      gross: result.gross.toFixed(2),
      wht: result.wht.toFixed(2),
      net: result.net.toFixed(2),
      rate: result.rate.toFixed(4),
      due: result.remittanceDue,
      priorMonthlyGross,
      threshold,
    };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

async function withWhtWrite(
  slug: string,
  roles: typeof DOCUMENT_WRITERS | typeof WHT_REMIT_ROLES,
  success: string,
  write: (
    tx: Prisma.TransactionClient,
    organisationId: string,
    actorUserId: string,
  ) => Promise<void>,
): Promise<WhtActionState> {
  const { organisationId } = await requireMembership(slug, roles);
  const { id: actorUserId } = await requireUser();
  try {
    await prisma.$transaction(async (tx) => {
      await lockForRoles(tx, organisationId, actorUserId, roles);
      await write(tx, organisationId, actorUserId);
    });
    revalidatePath(`/b/${slug}/payments`);
    return { success };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function saveWhtPayment(slug: string, _state: WhtActionState, form: FormData) {
  await requireMembership(slug, DOCUMENT_WRITERS);
  const parsed = whtPaymentInput
    .extend({ requestId: z.uuid(), expectedWht: whtMoney })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success || parsed.data.date > vatToday())
    return { error: "Check the payment fields and wait for the updated estimate." };
  const data = parsed.data;
  const state = await withWhtWrite(
    slug,
    DOCUMENT_WRITERS,
    "Payment recorded.",
    async (tx, organisationId, actorUserId) => {
      const paymentDate = utcWhtDate(data.date);
      const previous = await tx.whtEntry.findFirst({
        where: { organisationId, id: data.requestId },
        select: {
          direction: true,
          partyId: true,
          paymentDate: true,
          category: true,
          gross: true,
          wht: true,
        },
      });
      if (previous) {
        if (
          previous.direction === "DEDUCTED_BY_US" &&
          previous.partyId === data.partyId &&
          previous.paymentDate.getTime() === paymentDate.getTime() &&
          previous.category === data.category &&
          previous.gross.eq(data.gross) &&
          previous.wht.eq(data.expectedWht)
        )
          return;
        throw new BusinessDocumentError(
          "This payment form has already been used. Refresh before recording another payment.",
        );
      }
      await assertOpenPeriods(tx, organisationId, [paymentDate], ["WHT"], actorUserId);
      const { result, rule } = await prepareOutgoingWht(slug, data, tx);
      if (!result.wht.eq(data.expectedWht))
        throw new BusinessDocumentError(
          "The estimate changed. Refresh the page and check it again before saving.",
        );
      await tx.whtEntry.create({
        data: {
          id: data.requestId,
          organisationId,
          direction: "DEDUCTED_BY_US",
          partyId: data.partyId,
          paymentDate,
          category: data.category,
          ruleSetId: rule.id,
          gross: result.gross.toFixed(2),
          wht: result.wht.toFixed(2),
          net: result.net.toFixed(2),
          rate: result.rate.toFixed(4),
          certificateNo: result.certificateRequired ? `WHT-${data.requestId.toUpperCase()}` : null,
        },
      });
      await writeAudit(tx, {
        organisationId,
        actorUserId,
        action: "record_wht_payment",
        entityType: "WhtEntry",
        entityId: data.requestId,
      });
    },
  );
  return state.success ? { ...state, nextRequestId: randomUUID() } : state;
}

export async function saveWhtReceipt(slug: string, _state: WhtActionState, form: FormData) {
  await requireMembership(slug, DOCUMENT_WRITERS);
  const parsed = z
    .object({
      partyId: recordId,
      date: whtDate,
      gross: whtMoney,
      withheld: whtMoney,
      certificate: certificateReference,
    })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success || parsed.data.date > vatToday())
    return { error: "Check the receipt date, certificate number and amounts." };
  const data = parsed.data;
  const result = whtReceiptAmounts(data.gross, data.withheld);
  if (!result)
    return { error: "Tax withheld must be greater than zero and no more than the gross amount." };
  return withWhtWrite(
    slug,
    DOCUMENT_WRITERS,
    "Certificate received and recorded.",
    async (tx, organisationId, actorUserId) => {
      const paymentDate = utcWhtDate(data.date);
      await assertOpenPeriods(tx, organisationId, [paymentDate], ["WHT", "CIT"], actorUserId);
      const party = await tx.party.findFirst({
        where: { organisationId, id: data.partyId },
        select: { id: true },
      });
      if (!party) throw new BusinessDocumentError("Choose a payer from this workspace.");
      const duplicate = await tx.whtEntry.findFirst({
        where: {
          organisationId,
          partyId: party.id,
          direction: "DEDUCTED_FROM_US",
          certificateNo: { equals: data.certificate, mode: "insensitive" },
        },
        select: { id: true },
      });
      if (duplicate)
        throw new BusinessDocumentError("This payer’s certificate is already recorded.");
      const rule = await whtRule(slug, data.date, tx);
      const { id } = await tx.whtEntry.create({
        data: {
          organisationId,
          direction: "DEDUCTED_FROM_US",
          partyId: party.id,
          paymentDate,
          category: "RECEIVED_CERTIFICATE",
          ruleSetId: rule.id,
          certificateNo: data.certificate,
          gross: result.gross.toFixed(2),
          wht: result.wht.toFixed(2),
          net: result.net.toFixed(2),
          rate: result.rate.toFixed(4),
        },
        select: { id: true },
      });
      await writeAudit(tx, {
        organisationId,
        actorUserId,
        action: "record_wht_receipt",
        entityType: "WhtEntry",
        entityId: id,
      });
    },
  );
}

export async function recordWhtRemittance(slug: string, _state: WhtActionState, form: FormData) {
  await requireMembership(slug, WHT_REMIT_ROLES);
  const month = parseWhtMonth(form.get("month"));
  const parsed = z
    .object({ paidOn: whtDate, reference: certificateReference, amount: whtMoney })
    .safeParse(Object.fromEntries(form));
  if (!month.success || !parsed.success || parsed.data.paidOn > vatToday())
    return { error: "Check the payment date, amount and payment reference." };
  const { paidOn, reference, amount } = parsed.data;
  const period = vatPeriodFor(`${month.data}-01`, "MONTHLY");
  return withWhtWrite(
    slug,
    WHT_REMIT_ROLES,
    "Remittance recorded.",
    async (tx, organisationId, actorUserId) => {
      const where = {
        organisationId,
        direction: "DEDUCTED_BY_US" as const,
        paymentDate: { gte: utcWhtDate(period.start), lte: utcWhtDate(period.end) },
        remittedInPaymentId: null,
        wht: { gt: 0 },
      };
      const entries = await tx.whtEntry.findMany({
        where,
        select: { id: true, wht: true, paymentDate: true },
      });
      const date = utcWhtDate(paidOn);
      if (entries.some((entry) => entry.paymentDate > date))
        throw new BusinessDocumentError(
          "Choose a date on or after the last deduction you are remitting.",
        );
      const total = whtPaymentTotal(entries.map((row) => row.wht.toFixed(2)));
      if (total.isZero() || !total.eq(amount))
        throw new BusinessDocumentError(
          "The outstanding amount changed. Refresh and review it before recording a payment.",
        );
      const deductionDates = [...new Set(entries.map((entry) => entry.paymentDate.getTime()))].map(
        (value) => new Date(value),
      );
      await assertOpenPeriods(tx, organisationId, deductionDates, ["WHT"], actorUserId);
      const existing = await tx.orgTaxPayment.findFirst({
        where: {
          organisationId,
          taxType: "WHT",
          reference: { equals: reference, mode: "insensitive" },
        },
        select: { id: true },
      });
      if (existing)
        throw new BusinessDocumentError("This remittance reference is already recorded.");
      const payment = await tx.orgTaxPayment.create({
        data: { organisationId, taxType: "WHT", paidOn: date, reference, amount: total.toFixed(2) },
        select: { id: true },
      });
      const linked = await tx.whtEntry.updateMany({
        where: { ...where, id: { in: entries.map((entry) => entry.id) } },
        data: { remittedInPaymentId: payment.id },
      });
      if (linked.count !== entries.length)
        throw new BusinessDocumentError("The deductions changed. Refresh and try again.");
      await writeAudit(tx, {
        organisationId,
        actorUserId,
        action: "record_wht_remittance",
        entityType: "OrgTaxPayment",
        entityId: payment.id,
      });
    },
  );
}
