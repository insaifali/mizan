import { allowOperation, rateLimitResponse } from "@/server/operation-limit";
import { redirect } from "next/navigation";
import { isFrozen, periodHref } from "@/lib/business/period-workflow";
import { getPeriodRecord } from "@/server/business/period-data";
import { encodeVatCsv } from "@/lib/business/vat-csv";
import { vatInputLabels } from "@/lib/business/vat-display";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/server/audit";
import { requireMembership, requireUser } from "@/server/auth";
import { loadVatSchedule, VAT_EXPORT_ROLES } from "@/server/business/vat";

export async function GET(
  _request: Request,
  { params }: RouteContext<"/b/[orgSlug]/tax/vat/[periodStart]/schedule.csv">,
) {
  const { orgSlug, periodStart } = await params;
  const { organisationId } = await requireMembership(orgSlug, VAT_EXPORT_ROLES);
  const record = await getPeriodRecord(orgSlug, "VAT", periodStart);
  if (record.existing && isFrozen(record.existing.status))
    redirect(`${periodHref(orgSlug, "VAT", periodStart)}/snapshot.csv`);
  const user = await requireUser();
  if (!(await allowOperation(user.id, organisationId, "export")))
    return rateLimitResponse("export");
  const schedule = await loadVatSchedule(orgSlug, periodStart);
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  if (schedule.error !== null) return new Response(schedule.error, { status: 409, headers });

  const amount = (value: string) => ({ amount: value });
  const sources = [
    { code: "VAT deadlines", ...schedule.deadlines },
    { code: "Input VAT credit limits", ...schedule.limits },
    ...schedule.snapshotRules,
    ...(schedule.recovery && schedule.purchases.some((line) => line.status === "APPORTION")
      ? [{ code: "VAT apportionment", ...schedule.recovery }]
      : []),
  ];
  const csv = encodeVatCsv([
    [
      "VAT schedule preview",
      schedule.period.start,
      schedule.period.end,
      schedule.workspace.currency,
    ],
    ["Period status", schedule.status],
    ["Filing date used for credit checks", schedule.filingDate],
    ["Payment due", schedule.paymentDue],
    ["Return due", schedule.returnDue],
    ["Output VAT", amount(schedule.outputVat)],
    ["Claimable input VAT", amount(schedule.inputVat)],
    ["Expired input VAT", amount(schedule.expiredVat)],
    [
      "Estimated net VAT (negative means excess)",
      schedule.netVat === null ? "Pending review" : amount(schedule.netVat),
    ],
    [],
    ["Sale", "Issue date", "Customer", "Output VAT", "Rule IDs"],
    ...schedule.sales.map((sale) => [
      sale.number,
      sale.date,
      sale.party,
      amount(sale.vat),
      sale.ruleIds.join(" "),
    ]),
    [],
    [
      "Supplier invoice",
      "Invoice date",
      "Supplier",
      "Description",
      "Customs date",
      "Credit deadline",
      "Input VAT status",
      "Recorded VAT",
      "Included VAT",
    ],
    ...schedule.purchases.map((line) => [
      line.number,
      line.date,
      line.party,
      line.description,
      line.customsDate ?? "",
      line.deadline ?? "",
      vatInputLabels[line.status],
      amount(line.recordedVat),
      amount(line.inputVat),
    ]),
    [],
    ["Rule ID", "Rule", "Version", "Source", "Source note"],
    ...sources.map((rule) => [
      rule.id,
      rule.code,
      String(rule.version),
      rule.sourceUrl ?? "",
      rule.sourceNote ?? "",
    ]),
  ]);
  await prisma.$transaction((tx) =>
    writeAudit(tx, {
      organisationId,
      actorUserId: user.id,
      action: "export_vat",
      entityType: "TaxPeriod",
      entityId: schedule.period.id,
      after: { periodStart: schedule.period.start, periodEnd: schedule.period.end },
    }),
  );
  return new Response(csv, {
    headers: {
      ...headers,
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="vat-${schedule.period.start}.csv"`,
    },
  });
}
