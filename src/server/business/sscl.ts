import "server-only";
import { notFound } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { computeSsclPeriod } from "@/lib/engines/business/sscl";
import { vatPeriodFor } from "@/lib/engines/business/vat-periods";
import { RuleNeedsVerification } from "@/lib/rules/errors";
import { requireMembership } from "@/server/auth";
import { getRule } from "./rules";
import { vatToday } from "./vat";

export const SSCL_EXPORT_ROLES = ["OWNER", "ACCOUNTANT", "VIEWER"] as const;
const SSCL_READ_ROLES = [...SSCL_EXPORT_ROLES, "BOOKKEEPER"] as const;
const quarterStart = z
  .string()
  .regex(/^\d{4}-(?:01|04|07|10)-01$/)
  .refine((date) => date >= "1900-01-01" && date <= "9998-10-01");
const utc = (date: string) => new Date(`${date}T00:00:00Z`);

async function optionalRule<T>(request: Promise<T>) {
  try {
    return await request;
  } catch (error) {
    if (error instanceof RuleNeedsVerification) return null;
    throw error;
  }
}

export async function loadSsclSchedule(slug: string, requested: unknown) {
  const { organisationId, role } = await requireMembership(slug, SSCL_READ_ROLES);
  const today = vatToday();
  const currentStart = vatPeriodFor(today, "QUARTERLY").start;
  const start = requested === undefined ? currentStart : requested;
  const parsed = quarterStart.safeParse(start);
  if (!parsed.success || parsed.data > currentStart) notFound();
  const period = vatPeriodFor(parsed.data, "QUARTERLY");
  const cutoff = today < period.end ? today : period.end;
  const [organisation, rateRule, thresholdRule] = await Promise.all([
    prisma.organisation.findUniqueOrThrow({
      where: { id: organisationId },
      select: { currency: true, ssclRegistered: true },
    }),
    optionalRule(getRule(slug, "SSCL", period.end, "LK_SSCL")),
    optionalRule(getRule(slug, "SSCL", period.end, "LK_SSCL_REGISTRATION")),
  ]);
  const context = {
    currentStart,
    organisationId,
    organisation,
    role,
    period,
    thresholdRule,
    rateRule,
  };
  if (!rateRule) return { ...context, result: null };

  const invoices = await prisma.salesInvoice.findMany({
    where: {
      organisationId,
      status: "POSTED",
      issueDate: { gte: utc(period.start), lte: utc(cutoff) },
    },
    orderBy: [{ issueDate: "asc" }, { number: "asc" }],
    select: {
      number: true,
      issueDate: true,
      party: { select: { name: true } },
      lines: {
        where: { organisationId },
        orderBy: [{ position: "asc" }, { id: "asc" }],
        select: { id: true, description: true, net: true, ssclActivity: true },
      },
    },
  });

  const result = computeSsclPeriod(
    invoices.flatMap((invoice) =>
      invoice.lines.map((line) => ({
        id: line.id,
        date: invoice.issueDate.toISOString().slice(0, 10),
        status: "POSTED" as const,
        activity: line.ssclActivity,
        amount: line.net.toFixed(2),
        number: invoice.number,
        customer: invoice.party.name,
        description: line.description,
      })),
    ),
    period,
    { ...rateRule.params, ...thresholdRule?.params },
  );
  return { ...context, rateRule, result };
}
