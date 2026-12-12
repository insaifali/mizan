import "server-only";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import type { TaxType } from "@/generated/prisma/enums";
import { prisma } from "@/lib/db";
import { RuleNeedsVerification } from "@/lib/rules/errors";
import { ruleSchemas, type RuleCode, type RuleParams } from "@/lib/rules/schemas";
import { requireMembership } from "@/server/auth";

const baseCodes = {
  VAT: "LK_VAT_STANDARD",
  SSCL: "LK_SSCL",
  WHT: "LK_WHT",
  CIT: "LK_CIT",
} as const;

export async function getRule<T extends TaxType>(
  orgSlug: string,
  taxType: T,
  date: string,
): Promise<{
  id: string;
  version: number;
  sourceUrl: string;
  sourceNote: string;
  params: RuleParams<(typeof baseCodes)[T]>;
}>;
export async function getRule<C extends RuleCode>(
  orgSlug: string,
  taxType: TaxType,
  date: string,
  code: C,
  tx?: Prisma.TransactionClient,
): Promise<{
  id: string;
  version: number;
  sourceUrl: string;
  sourceNote: string;
  params: RuleParams<C>;
}>;
export async function getRule(
  orgSlug: string,
  taxType: TaxType,
  date: string,
  code?: RuleCode,
  tx?: Prisma.TransactionClient,
) {
  const { organisationId, organisation } = await requireMembership(orgSlug);
  return getScopedRule(
    { organisationId, countryCode: organisation.countryCode },
    taxType,
    date,
    code ?? baseCodes[taxType],
    tx,
  );
}

// Callers resolve the tenant through membership or the authenticated scheduler.
export async function getScopedRule<C extends RuleCode>(
  { organisationId, countryCode }: { organisationId: string; countryCode: string },
  taxType: TaxType,
  date: string,
  ruleCode: C,
  tx?: Prisma.TransactionClient,
) {
  if (
    !ruleCode?.startsWith(`LK_${taxType}`) ||
    !Object.hasOwn(ruleSchemas, ruleCode) ||
    !z.iso.date().safeParse(date).success
  ) {
    throw new RuleNeedsVerification(ruleCode ?? "Invalid rule request");
  }

  const asOf = new Date(`${date}T00:00:00Z`);
  const rows = await (tx ?? prisma).taxRuleSet.findMany({
    where: {
      countryCode,
      taxType,
      code: ruleCode,
      status: { in: ["ENACTED", "NEEDS_VERIFICATION"] },
      effectiveFrom: { lte: asOf },
      AND: [
        { OR: [{ effectiveTo: null }, { effectiveTo: { gte: asOf } }] },
        { OR: [{ organisationId }, { organisationId: null }] },
      ],
    },
    orderBy: [{ effectiveFrom: "desc" }, { version: "desc" }],
    select: {
      id: true,
      organisationId: true,
      version: true,
      status: true,
      params: true,
      sourceUrl: true,
      sourceNote: true,
    },
  });
  const row =
    rows.find((candidate) => candidate.organisationId === organisationId) ??
    rows.find((candidate) => candidate.organisationId === null);
  if (!row || row.status !== "ENACTED" || !row.sourceUrl?.trim() || !row.sourceNote?.trim()) {
    throw new RuleNeedsVerification(ruleCode);
  }
  const parsed = ruleSchemas[ruleCode].safeParse(row.params);
  if (!parsed.success) throw new RuleNeedsVerification(ruleCode);
  return {
    id: row.id,
    version: row.version,
    sourceUrl: row.sourceUrl,
    sourceNote: row.sourceNote,
    params: parsed.data as RuleParams<C>,
  };
}
