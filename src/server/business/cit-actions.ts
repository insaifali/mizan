"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Prisma, Role } from "@/generated/prisma/client";
import {
  adjustmentKind,
  assetInput,
  AUDITED_PROFIT,
  INACTIVE_AUDITED_PROFIT,
  REVIEW_ROLES,
  type CitActionState,
} from "@/lib/business/cit";
import { DOCUMENT_WRITERS, recordId } from "@/lib/business/sales";
import { certificateReference, whtDate, whtMoney } from "@/lib/business/wht";
import { prisma } from "@/lib/db";
import { citInstalmentSchedule } from "@/lib/engines/business/cit";
import { d } from "@/lib/money";
import { RuleNeedsVerification } from "@/lib/rules/errors";
import { writeAudit } from "@/server/audit";
import { requireMembership, requireUser } from "@/server/auth";
import { readCitYear } from "./cit-data";
import { lockForRoles } from "./organisation-lock";
import { assertOpenPeriods, BusinessDocumentError, invalidateReviewedPeriods } from "./period-lock";
import { getRule } from "./rules";
import { vatToday } from "./vat";
import { utcWhtDate, whtIso } from "./wht-data";

async function writeCit(
  slug: string,
  roles: readonly Role[],
  success: string,
  write: (
    tx: Prisma.TransactionClient,
    organisationId: string,
    actorUserId: string,
  ) => Promise<void>,
): Promise<CitActionState> {
  const { organisationId } = await requireMembership(slug, roles);
  const { id } = await requireUser();
  try {
    await prisma.$transaction(async (tx) => {
      await lockForRoles(tx, organisationId, id, roles);
      await write(tx, organisationId, id);
    });
    revalidatePath(`/b/${slug}/assets`);
    revalidatePath(`/b/${slug}/tax/cit`);
    return { success };
  } catch (error) {
    if (error instanceof BusinessDocumentError) return { error: error.message };
    if (error instanceof RuleNeedsVerification)
      return { error: "A verified rule is required for this assessment year." };
    throw error;
  }
}

async function openCitPeriod(
  tx: Prisma.TransactionClient,
  organisationId: string,
  year: ReturnType<typeof readCitYear>,
  actorUserId: string,
) {
  const organisation = await tx.organisation.findUniqueOrThrow({
    where: { id: organisationId },
    select: { entityType: true },
  });
  if (organisation.entityType !== "COMPANY")
    throw new BusinessDocumentError("Corporate tax records require a company workspace.");
  const periodStart = utcWhtDate(year.ya.start);
  const periodEnd = utcWhtDate(year.ya.end);
  const existing = await tx.taxPeriod.findFirst({
    where: {
      organisationId,
      taxType: "CIT",
      periodStart: { lte: periodEnd },
      periodEnd: { gte: periodStart },
    },
    select: { id: true, periodStart: true, periodEnd: true, status: true },
  });
  if (existing) {
    if (
      ["FILED", "LOCKED"].includes(existing.status) ||
      whtIso(existing.periodStart) !== year.ya.start ||
      whtIso(existing.periodEnd) !== year.ya.end
    )
      throw new BusinessDocumentError(
        "This assessment year is closed or overlaps a saved tax period.",
      );
    if (existing.status === "REVIEWED")
      await invalidateReviewedPeriods(tx, organisationId, actorUserId, { id: existing.id });
    return existing;
  }
  return tx.taxPeriod.create({
    data: {
      organisationId,
      taxType: "CIT",
      periodStart,
      periodEnd,
      label: `YA ${year.year}/${String(year.year + 1).slice(-2)}`,
    },
    select: { id: true },
  });
}

export async function saveFixedAsset(
  slug: string,
  _state: CitActionState,
  form: FormData,
): Promise<CitActionState> {
  await requireMembership(slug, DOCUMENT_WRITERS);
  const parsed = assetInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Check the asset name, class, dates and amounts." };
  const { id, name, assetClass, cost, dateInUse, disposedOn, disposalProceeds } = parsed.data;
  const today = vatToday();
  if (d(cost).lte(0)) return { error: "Enter a purchase cost greater than zero." };
  if (dateInUse > today) return { error: "Date first used must be today or earlier." };
  if (disposedOn && disposedOn < dateInUse)
    return { error: "Disposal date must be on or after the date first used." };
  if (disposedOn && disposedOn > today) return { error: "Disposal date must be today or earlier." };
  if (disposedOn && !disposalProceeds)
    return { error: "Enter disposal proceeds. Use 0 if you received no money." };
  if (!disposedOn && disposalProceeds)
    return { error: "Enter the date the asset was disposed of." };
  return writeCit(
    slug,
    DOCUMENT_WRITERS,
    id ? "Asset updated." : "Asset recorded.",
    async (tx, organisationId, actorUserId) => {
      const values = {
        name,
        assetClass,
        cost,
        dateInUse: utcWhtDate(dateInUse),
        disposedOn: disposedOn ? utcWhtDate(disposedOn) : null,
        disposalProceeds: disposalProceeds || null,
      };
      const previous = id
        ? await tx.fixedAsset.findFirst({
            where: { organisationId, id },
            select: { id: true, dateInUse: true, disposedOn: true },
          })
        : null;
      if (id && !previous) throw new BusinessDocumentError("Asset unavailable.");
      const dates = [
        values.dateInUse,
        values.disposedOn,
        previous?.dateInUse,
        previous?.disposedOn,
      ].filter((date): date is Date => Boolean(date));
      await assertOpenPeriods(tx, organisationId, dates, ["CIT"], actorUserId);
      const asset =
        previous ??
        (await tx.fixedAsset.create({ data: { ...values, organisationId }, select: { id: true } }));
      if (previous)
        await tx.fixedAsset.updateMany({
          where: { organisationId, id: previous.id },
          data: values,
        });
      await writeAudit(tx, {
        organisationId,
        actorUserId,
        action: previous ? "edit_fixed_asset" : "record_fixed_asset",
        entityType: "FixedAsset",
        entityId: asset.id,
      });
    },
  );
}

export async function saveAuditedProfit(
  slug: string,
  yearValue: string,
  _state: CitActionState,
  form: FormData,
): Promise<CitActionState> {
  await requireMembership(slug, REVIEW_ROLES);
  const year = readCitYear(yearValue);
  const returnToPosted = form.get("basis") === "posted";
  const profit = z
    .string()
    .regex(/^-?\d{1,14}(?:\.\d{1,2})?$/)
    .safeParse(form.get("profit"));
  if (!returnToPosted && !profit.success)
    return { error: "Enter the accounting profit or loss from the audited statements." };
  return writeCit(
    slug,
    REVIEW_ROLES,
    returnToPosted ? "Using posted documents." : "Audited profit saved.",
    async (tx, organisationId, actorUserId) => {
      const period = await openCitPeriod(tx, organisationId, year, actorUserId);
      const where = { organisationId, periodId: period.id };
      const auditedScope = { ...where, kind: { in: [AUDITED_PROFIT, INACTIVE_AUDITED_PROFIT] } };
      const previous = await tx.citAdjustment.findFirst({
        where: auditedScope,
        select: { id: true },
      });
      if (returnToPosted) {
        if (!previous) return;
        await tx.citAdjustment.updateMany({
          where: auditedScope,
          data: { kind: INACTIVE_AUDITED_PROFIT },
        });
      } else if (profit.success) {
        if (previous)
          await tx.citAdjustment.updateMany({
            where: { ...auditedScope, id: previous.id },
            data: { kind: AUDITED_PROFIT, amount: profit.data },
          });
        else
          await tx.citAdjustment.create({
            data: {
              ...where,
              kind: AUDITED_PROFIT,
              description: "Audited accounting profit",
              amount: profit.data,
            },
          });
      }
      await writeAudit(tx, {
        organisationId,
        actorUserId,
        action: "update_cit_basis",
        entityType: "TaxPeriod",
        entityId: period.id,
        after: { basis: returnToPosted ? "POSTED" : "AUDITED" },
      });
    },
  );
}

export async function saveCitAdjustment(
  slug: string,
  yearValue: string,
  _state: CitActionState,
  form: FormData,
): Promise<CitActionState> {
  await requireMembership(slug, REVIEW_ROLES);
  const year = readCitYear(yearValue);
  const parsed = z
    .object({
      id: recordId.optional(),
      kind: adjustmentKind,
      description: z.string().trim().min(1).max(200),
      amount: whtMoney,
    })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Check the adjustment type, description and amount." };
  const { id, ...values } = parsed.data;
  return writeCit(
    slug,
    REVIEW_ROLES,
    "Tax adjustment saved.",
    async (tx, organisationId, actorUserId) => {
      const period = await openCitPeriod(tx, organisationId, year, actorUserId);
      const scope = { organisationId, periodId: period.id };
      if (id) {
        const changed = await tx.citAdjustment.updateMany({
          where: { ...scope, id, kind: { in: adjustmentKind.options } },
          data: values,
        });
        if (!changed.count) throw new BusinessDocumentError("Adjustment unavailable.");
      }
      const row = id
        ? { id }
        : await tx.citAdjustment.create({ data: { ...scope, ...values }, select: { id: true } });
      await writeAudit(tx, {
        organisationId,
        actorUserId,
        action: "save_cit_adjustment",
        entityType: "CitAdjustment",
        entityId: row.id,
      });
    },
  );
}

export async function recordCitInstalment(
  slug: string,
  yearValue: string,
  _state: CitActionState,
  form: FormData,
): Promise<CitActionState> {
  await requireMembership(slug, REVIEW_ROLES);
  const year = readCitYear(yearValue);
  const parsed = z
    .object({
      slot: z.enum(["1", "2", "3", "4"]),
      paidOn: whtDate,
      reference: certificateReference,
      amount: whtMoney,
    })
    .safeParse(Object.fromEntries(form));
  if (
    !parsed.success ||
    d(parsed.data.amount).lte(0) ||
    parsed.data.paidOn > vatToday() ||
    parsed.data.paidOn < year.ya.start
  )
    return {
      error:
        "Use a positive amount, a payment date in or after the assessment year, and an IRD reference.",
    };
  const { slot, paidOn, reference, amount } = parsed.data;
  return writeCit(
    slug,
    REVIEW_ROLES,
    "Instalment payment recorded.",
    async (tx, organisationId, actorUserId) => {
      const period = await openCitPeriod(tx, organisationId, year, actorUserId);
      const rule = await getRule(slug, "CIT", year.ya.start, "LK_CIT_INSTALMENT_DATES", tx);
      const dates = citInstalmentSchedule(year.ya, rule.params);
      const existing = await tx.orgTaxPayment.findFirst({
        where: {
          organisationId,
          taxType: "CIT",
          reference: { equals: reference, mode: "insensitive" },
        },
        select: { id: true },
      });
      if (existing)
        throw new BusinessDocumentError("This CIT payment reference is already recorded.");
      const payment = await tx.orgTaxPayment.create({
        data: {
          organisationId,
          taxType: "CIT",
          periodId: period.id,
          paidOn: utcWhtDate(paidOn),
          amount,
          reference,
          note: `Instalment ${slot} · ${dates[Number(slot) - 1]}`,
        },
        select: { id: true },
      });
      await writeAudit(tx, {
        organisationId,
        actorUserId,
        action: "record_cit_instalment",
        entityType: "OrgTaxPayment",
        entityId: payment.id,
      });
    },
  );
}
