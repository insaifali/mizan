import { allowOperation, rateLimitResponse } from "@/server/operation-limit";
import { notFound } from "next/navigation";
import { encodeVatCsv } from "@/lib/business/vat-csv";
import { isFrozen } from "@/lib/business/period-workflow";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/server/audit";
import { requireMembership, requireUser } from "@/server/auth";
import { getPeriodRecord } from "@/server/business/period-data";
import { VAT_EXPORT_ROLES } from "@/server/business/vat";

export async function GET(
  _request: Request,
  { params }: RouteContext<"/b/[orgSlug]/tax/periods/[tax]/[start]/snapshot.csv">,
) {
  const { orgSlug, tax, start } = await params;
  const { organisationId } = await requireMembership(orgSlug, VAT_EXPORT_ROLES);
  const { id: actorUserId } = await requireUser();
  if (!(await allowOperation(actorUserId, organisationId, "export")))
    return rateLimitResponse("export");
  const { existing, saved } = await getPeriodRecord(orgSlug, tax.toUpperCase(), start);
  if (!existing || !isFrozen(existing.status) || !saved?.current) notFound();
  const snapshot = saved.current;
  const numeric = (value: string) => (/^-?\d+\.\d+$/.test(value) ? { amount: value } : value);
  const csv = encodeVatCsv([
    [
      "Frozen tax figures",
      tax.toUpperCase(),
      start,
      existing.periodEnd.toISOString().slice(0, 10),
      snapshot.currency,
    ],
    ["IRD reference", existing.filingRef ?? ""],
    ...snapshot.summary.map((item) => [item.label, numeric(item.value)]),
    ...snapshot.documents.flatMap((item) => [
      [],
      [item.label],
      item.heading,
      ...item.rows.map((row) => row.map(numeric)),
    ]),
    [],
    ["Rule", "ID", "Version", "Source"],
    ...snapshot.rules.map((item) => [
      item.label,
      item.id,
      String(item.version),
      item.sourceUrl ?? "",
    ]),
  ]);
  await prisma.$transaction((tx) =>
    writeAudit(tx, {
      organisationId,
      actorUserId,
      action: "export_period_snapshot",
      entityId: existing.id,
      entityType: "TaxPeriod",
    }),
  );
  return new Response(csv, {
    headers: {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="tax-${tax.toLowerCase()}-${start}.csv"`,
    },
  });
}
