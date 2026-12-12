import Link from "next/link";
import { notFound } from "next/navigation";
import { PrintReportButton } from "@/components/reports/report-actions";
import { recordId } from "@/lib/business/sales";
import { vatDate } from "@/lib/business/vat-display";
import { WHT_READ_ROLES, WHT_REMIT_ROLES } from "@/lib/business/wht";
import { prisma } from "@/lib/db";
import { formatMoney, formatRate } from "@/lib/money";
import { whtParams } from "@/lib/rules/schemas";
import { requireMembership } from "@/server/auth";
import { decryptIdentifier } from "@/server/business/encryption";
import { whtIso } from "@/server/business/wht-data";

function certificateTin(encrypted: string | null | undefined, owner: string) {
  if (!encrypted) return null;
  try {
    return decryptIdentifier(encrypted, owner, "tin");
  } catch {
    return null;
  }
}

export default async function WhtCertificate({
  params,
}: PageProps<"/b/[orgSlug]/payments/certificates/[entryId]">) {
  const { orgSlug, entryId } = await params;
  const { organisationId, role } = await requireMembership(orgSlug, WHT_READ_ROLES);
  if (!recordId.safeParse(entryId).success) notFound();
  const revealTin = WHT_REMIT_ROLES.some((item) => item === role);
  const [entry, org] = await Promise.all([
    prisma.whtEntry.findFirst({
      where: {
        organisationId,
        id: entryId,
        direction: "DEDUCTED_BY_US",
        certificateNo: { not: null },
        wht: { gt: 0 },
      },
      select: {
        paymentDate: true,
        certificateNo: true,
        gross: true,
        rate: true,
        wht: true,
        net: true,
        category: true,
        partyId: true,
        ruleSetId: true,
        party: { select: { name: true, tin: revealTin } },
      },
    }),
    prisma.organisation.findUniqueOrThrow({
      where: { id: organisationId },
      select: { currency: true, legalName: true, countryCode: true, tin: revealTin },
    }),
  ]);
  if (!entry) notFound();
  const rule = await prisma.taxRuleSet.findFirst({
    where: {
      id: entry.ruleSetId,
      code: "LK_WHT",
      taxType: "WHT",
      countryCode: org.countryCode,
      status: "ENACTED",
      OR: [{ organisationId }, { organisationId: null }],
    },
    select: { params: true, sourceUrl: true, version: true },
  });
  const ruleValues = whtParams.safeParse(rule?.params);
  const category = ruleValues.success
    ? (ruleValues.data.categories.find((row) => row.key === entry.category)?.label ??
      entry.category)
    : entry.category;
  const money = (amount: { toFixed: (digits: number) => string }) =>
    formatMoney(amount.toFixed(2), org.currency);
  const orgTin = revealTin ? certificateTin(org.tin, organisationId) : null;
  const payeeTin = revealTin
    ? certificateTin(entry.party.tin, `${organisationId}:party:${entry.partyId}`)
    : null;
  const tinUnavailable = revealTin && ((org.tin && !orgTin) || (entry.party.tin && !payeeTin));
  return (
    <div className="space-y-4 pt-5">
      <header className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          className="inline-flex min-h-11 items-center text-sm underline"
          href={`/b/${orgSlug}/payments?month=${whtIso(entry.paymentDate).slice(0, 7)}`}
        >
          Back to payments
        </Link>
        <PrintReportButton />
      </header>
      <article className="tax-print-report panel space-y-5 p-5 sm:p-8">
        <header>
          <h1 className="text-3xl font-medium">Withholding tax certificate</h1>
          <p className="mt-2 text-sm text-muted-foreground">Prepared for review and signature</p>
        </header>
        {tinUnavailable && (
          <p className="text-sm">
            A stored tax identifier could not be read. Confirm the identifiers before issuing this
            certificate.
          </p>
        )}
        <dl className="grid gap-4 sm:grid-cols-2">
          {[
            ["Certificate reference", entry.certificateNo],
            ["Payment date", vatDate(whtIso(entry.paymentDate))],
            ["Withholding agent", org.legalName],
            ["Payee", entry.party.name],
            ...(orgTin ? [["Withholding agent TIN", orgTin]] : []),
            ...(payeeTin ? [["Payee TIN", payeeTin]] : []),
            ["Payment category", category],
            ["Withholding rate", formatRate(entry.rate.toFixed(4))],
            ["Gross amount", money(entry.gross)],
            ["Tax withheld", money(entry.wht)],
            ["Net paid to payee", money(entry.net)],
          ].map(([label, value]) => (
            <div key={label} className="min-w-0 wrap-anywhere">
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="font-medium">{value}</dd>
            </div>
          ))}
        </dl>
        {rule?.sourceUrl?.startsWith("https://") && (
          <a
            className="inline-flex min-h-11 items-center text-sm underline"
            href={rule.sourceUrl}
            target="_blank"
            rel="noreferrer"
          >
            Withholding rule v{rule.version}
          </a>
        )}
        <p className="border-t pt-4 text-sm">
          Authorised signature ____________________{" "}
          <span className="inline-block">Date ______________</span>
        </p>
      </article>
    </div>
  );
}
