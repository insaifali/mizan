import { allowOperation, rateLimitResponse } from "@/server/operation-limit";
import { notFound } from "next/navigation";
import { z } from "zod";
import { encodeVatCsv } from "@/lib/business/vat-csv";
import { isFrozen } from "@/lib/business/period-workflow";
import { prisma } from "@/lib/db";
import { requireMembership, requireUser } from "@/server/auth";
import { writeAudit } from "@/server/audit";
import { readCitYear } from "@/server/business/cit-data";
import { getPeriodRecord } from "@/server/business/period-data";
import { loadWhtMonth, utcWhtDate, whtIso } from "@/server/business/wht-data";
import { VAT_EXPORT_ROLES, vatToday } from "@/server/business/vat";

const reportName = z.enum(["wht", "certificates", "payments", "audit"]);
const amount = (value: { toFixed: (places: number) => string }) => ({ amount: value.toFixed(2) });

export async function GET(
  request: Request,
  { params }: { params: Promise<{ orgSlug: string; report: string }> },
) {
  const { orgSlug, report } = await params;
  const { organisationId } = await requireMembership(orgSlug, VAT_EXPORT_ROLES);
  const parsed = reportName.safeParse(report);
  if (!parsed.success) notFound();
  const query = new URL(request.url).searchParams;
  const user = await requireUser();
  if (!(await allowOperation(user.id, organisationId, "export")))
    return rateLimitResponse("export");
  const currentYear = vatToday().slice(0, 4);
  const year = query.get("year") ?? currentYear;
  if (!/^\d{4}$/.test(year) || year < "1900" || year > currentYear) notFound();
  const range = { gte: utcWhtDate(`${year}-01-01`), lt: utcWhtDate(`${Number(year) + 1}-01-01`) };
  let scope = year;
  let rows: Parameters<typeof encodeVatCsv>[0];

  switch (parsed.data) {
    case "wht": {
      const view = await loadWhtMonth(orgSlug, query.get("month") ?? undefined);
      scope = view.month;
      const record = await getPeriodRecord(orgSlug, "WHT", view.period.start);
      if (record.existing && isFrozen(record.existing.status)) {
        const snapshot = record.saved?.current;
        if (!snapshot) return new Response("Frozen figures are unavailable.", { status: 409 });
        rows = [
          ["Frozen WHT schedule", scope, snapshot.currency],
          ...snapshot.summary.map(({ label, value }) => [label, value]),
          ...snapshot.documents.flatMap(({ label, heading, rows }) => [
            [],
            [label],
            heading,
            ...rows,
          ]),
          [],
          ["Rule", "Version", "Source"],
          ...snapshot.rules.map(({ label, version, sourceUrl }) => [
            label,
            String(version),
            sourceUrl ?? "",
          ]),
        ];
        break;
      }
      rows = [
        ["WHT schedule", scope, view.currency],
        [
          "Date",
          "Payee",
          "Category",
          "Gross",
          "Withheld",
          "Net",
          "Due",
          "Certificate",
          "Remitted on",
          "Rule ID",
        ],
        ...view.rows.map((row) => [
          whtIso(row.paymentDate),
          row.party.name,
          row.label,
          amount(row.gross),
          amount(row.wht),
          amount(row.net),
          row.due ?? "",
          row.certificateNo ?? "",
          row.remittedInPayment ? whtIso(row.remittedInPayment.paidOn) : "",
          row.ruleSetId,
        ]),
        [],
        ["Rule ID", "Version", "Source"],
        ...view.rules.map((rule) => [rule.id, String(rule.version), rule.sourceUrl ?? ""]),
      ];
      break;
    }
    case "certificates": {
      const { ya } = readCitYear(query.get("year") ?? undefined);
      scope = ya.start;
      const entries = await prisma.whtEntry.findMany({
        where: {
          organisationId,
          certificateNo: { not: null },
          paymentDate: { gte: utcWhtDate(ya.start), lte: utcWhtDate(ya.end) },
        },
        orderBy: [{ paymentDate: "asc" }, { id: "asc" }],
        select: {
          paymentDate: true,
          certificateNo: true,
          direction: true,
          party: { select: { name: true } },
          gross: true,
          wht: true,
          net: true,
        },
      });
      rows = [
        ["Date", "Certificate", "Direction", "Party", "Gross", "Withheld", "Net"],
        ...entries.map((row) => [
          whtIso(row.paymentDate),
          row.certificateNo ?? "",
          row.direction,
          row.party.name,
          amount(row.gross),
          amount(row.wht),
          amount(row.net),
        ]),
      ];
      break;
    }
    case "payments": {
      const payments = await prisma.orgTaxPayment.findMany({
        where: { organisationId, paidOn: range },
        orderBy: [{ paidOn: "asc" }, { id: "asc" }],
        select: {
          paidOn: true,
          taxType: true,
          amount: true,
          reference: true,
          period: { select: { label: true } },
        },
      });
      rows = [
        ["Date", "Tax type", "Period", "Amount", "Reference"],
        ...payments.map((row) => [
          whtIso(row.paidOn),
          row.taxType,
          row.period?.label ?? "",
          amount(row.amount),
          row.reference ?? "",
        ]),
      ];
      break;
    }
    case "audit": {
      const events = await prisma.auditLog.findMany({
        where: { organisationId, createdAt: range },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: {
          createdAt: true,
          actorUserId: true,
          action: true,
          entityType: true,
          entityId: true,
        },
      });
      rows = [
        ["Date (UTC)", "Actor ID", "Action", "Record type", "Record ID"],
        ...events.map((row) => [
          row.createdAt.toISOString(),
          row.actorUserId,
          row.action,
          row.entityType,
          row.entityId,
        ]),
      ];
      break;
    }
  }

  await prisma.$transaction((tx) =>
    writeAudit(tx, {
      organisationId,
      actorUserId: user.id,
      action: "export_report",
      entityType: "Report",
      entityId: `${parsed.data}:${scope}`,
    }),
  );
  return new Response(encodeVatCsv(rows), {
    headers: {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${parsed.data}-${scope}.csv"`,
    },
  });
}
