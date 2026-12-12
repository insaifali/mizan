import { allowOperation, rateLimitResponse } from "@/server/operation-limit";
import { redirect } from "next/navigation";
import { isFrozen, periodHref } from "@/lib/business/period-workflow";
import { getPeriodRecord } from "@/server/business/period-data";
import { ssclOptions } from "@/lib/business/sales";
import { ssclDeadlineStatus, ssclThresholdLabel } from "@/lib/business/sscl-display";
import { encodeVatCsv } from "@/lib/business/vat-csv";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/server/audit";
import { requireMembership, requireUser } from "@/server/auth";
import { loadSsclSchedule, SSCL_EXPORT_ROLES } from "@/server/business/sscl";

export async function GET(
  request: Request,
  { params }: RouteContext<"/b/[orgSlug]/tax/sscl/schedule.csv">,
) {
  const { orgSlug } = await params;
  const { organisationId } = await requireMembership(orgSlug, SSCL_EXPORT_ROLES);
  const quarters = new URL(request.url).searchParams.getAll("quarter");
  const { organisation, period, result, rateRule, thresholdRule } = await loadSsclSchedule(
    orgSlug,
    quarters.length <= 1 ? quarters[0] : quarters,
  );
  const record = await getPeriodRecord(orgSlug, "SSCL", period.start);
  if (record.existing && isFrozen(record.existing.status))
    redirect(`${periodHref(orgSlug, "SSCL", period.start)}/snapshot.csv`);
  const user = await requireUser();
  if (!(await allowOperation(user.id, organisationId, "export")))
    return rateLimitResponse("export");
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  if (!result || !rateRule)
    return new Response("SSCL rates need verification for this quarter.", { status: 409, headers });
  const amount = (value: string) => ({ amount: value });
  const hasImports = result.breakdown.some((row) => row.activity === "IMPORT" && row.sales.length);
  const csv = encodeVatCsv([
    ["SSCL schedule estimate", period.start, period.end, organisation.currency],
    ["SSCL registration in workspace", organisation.ssclRegistered ? "On" : "Off"],
    ["Relevant turnover", amount(result.relevantTurnover.toFixed(2))],
    ["Liable turnover", amount(result.liableTurnover.toFixed(2))],
    ["Estimated levy", amount(result.levy.toFixed(2))],
    ["Levy rate (decimal)", amount(rateRule.params.rate)],
    ["Marked exempt", amount(result.exemptTurnover.toFixed(2))],
    ["Marked not applicable", amount(result.notApplicableTurnover.toFixed(2))],
    ["Threshold status", ssclThresholdLabel(result.threshold, hasImports)],
    [
      "Quarterly threshold",
      thresholdRule && !hasImports ? amount(thresholdRule.params.thresholdPerQuarter) : "",
    ],
    ["Deadlines", ssclDeadlineStatus],
    [],
    ["Activity", "Relevant turnover", "Liable share (decimal)", "Liable turnover"],
    ...result.breakdown.map((row) => [
      ssclOptions[row.activity],
      amount(row.turnover.toFixed(2)),
      amount(row.share),
      amount(row.liableTurnover.toFixed(2)),
    ]),
    [],
    ["Activity", "Invoice date", "Invoice number", "Customer", "Description", "Sales turnover"],
    ...[
      ...result.breakdown.flatMap((row) => row.sales),
      ...result.exempt,
      ...result.notApplicable,
    ].map((line) => [
      ssclOptions[line.activity],
      line.date,
      line.number,
      line.customer,
      line.description,
      amount(String(line.amount)),
    ]),
    [],
    ["Rule", "Rule ID", "Version", "Source", "Source note"],
    [
      "Levy and activity shares",
      rateRule.id,
      String(rateRule.version),
      rateRule.sourceUrl,
      rateRule.sourceNote,
    ],
    ...(thresholdRule
      ? [
          [
            "Registration threshold",
            thresholdRule.id,
            String(thresholdRule.version),
            thresholdRule.sourceUrl,
            thresholdRule.sourceNote,
          ],
        ]
      : []),
  ]);
  await prisma.$transaction((tx) =>
    writeAudit(tx, {
      organisationId,
      actorUserId: user.id,
      action: "export_sscl",
      entityType: "TaxPeriod",
      entityId: `sscl-preview:${period.start}`,
      after: { periodStart: period.start, periodEnd: period.end },
    }),
  );
  return new Response(csv, {
    headers: {
      ...headers,
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="sscl-${period.start}.csv"`,
    },
  });
}
