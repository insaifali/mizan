import "server-only";
import type { TaxType } from "@/generated/prisma/client";
import type { PeriodSnapshot } from "@/lib/business/period-workflow";
import { ssclOptions } from "@/lib/business/sales";
import { formatRate } from "@/lib/money";
import { whtPaymentTotal } from "@/lib/engines/business/wht";
import { loadCit } from "./cit-data";
import { BusinessDocumentError } from "./period-lock";
import { loadSsclSchedule } from "./sscl";
import { loadVatSchedule } from "./vat";
import { loadWhtMonth, whtIso } from "./wht-data";

function rule(label: string, entry: { id: string; version: number; sourceUrl: string | null }) {
  return { label, id: entry.id, version: entry.version, sourceUrl: entry.sourceUrl };
}

function makeSnapshot(
  currency: string,
  figures: [string, string][],
  rules: PeriodSnapshot["rules"],
  documents: PeriodSnapshot["documents"],
): PeriodSnapshot {
  return {
    version: 1,
    currency,
    summary: figures.map(([label, value]) => ({ label, value })),
    rules: rules.sort((a, b) => a.id.localeCompare(b.id)),
    documents,
  };
}

export async function buildPeriodSnapshot(
  slug: string,
  tax: TaxType,
  start: string,
): Promise<PeriodSnapshot> {
  if (tax === "VAT") {
    const vat = await loadVatSchedule(slug, start);
    if (vat.error !== null || vat.netVat === null)
      throw new BusinessDocumentError(
        "Resolve the pending VAT figures before marking the period reviewed.",
      );
    return makeSnapshot(
      vat.workspace.currency,
      [
        ["Output VAT", vat.outputVat],
        ["Claimable input VAT", vat.inputVat],
        ["Expired input VAT", vat.expiredVat],
        ["Net VAT", vat.netVat],
        ["Payment due", vat.paymentDue],
        ["Return due", vat.returnDue],
      ],
      [
        rule("Input credit limits", vat.limits),
        rule("Payment and return dates", vat.deadlines),
        ...vat.snapshotRules.map((row) => rule(row.code, row)),
        ...(vat.recovery ? [rule("Input VAT apportionment", vat.recovery)] : []),
      ],
      [
        {
          label: "Sales",
          heading: ["Document", "Date", "Customer", "VAT", "Rule IDs"],
          rows: vat.sales.map((row) => [
            row.number,
            row.date,
            row.party,
            row.vat,
            row.ruleIds.join(", "),
          ]),
        },
        {
          label: "Purchase lines",
          heading: [
            "Document",
            "Date",
            "Supplier",
            "Description",
            "Customs date",
            "Credit deadline",
            "Status",
            "Recorded VAT",
            "Included VAT",
          ],
          rows: vat.purchases.map((row) => [
            row.number,
            row.date,
            row.party,
            row.description,
            row.customsDate ?? "",
            row.deadline ?? "",
            row.status,
            row.recordedVat,
            row.inputVat,
          ]),
        },
      ],
    );
  }
  if (tax === "SSCL") {
    const { result, rateRule, thresholdRule, organisation } = await loadSsclSchedule(slug, start);
    if (!result || !rateRule || !thresholdRule)
      throw new BusinessDocumentError(
        "Verified SSCL rates and thresholds are required for review.",
      );
    const lines = [
      ...result.breakdown.flatMap((item) => item.sales),
      ...result.exempt,
      ...result.notApplicable,
    ];
    return makeSnapshot(
      organisation.currency,
      [
        ["Relevant turnover", result.relevantTurnover.toFixed(2)],
        ["Liable turnover", result.liableTurnover.toFixed(2)],
        ["Exempt turnover", result.exemptTurnover.toFixed(2)],
        ["Levy", result.levy.toFixed(2)],
        ["Registration threshold", thresholdRule.params.thresholdPerQuarter],
        [
          "Threshold status",
          lines.some((line) => line.activity === "IMPORT")
            ? "Importer threshold needs review"
            : (result.threshold ?? "Needs verification"),
        ],
        ["Payment and return dates", "Need verification"],
      ],
      [rule("SSCL rates", rateRule), rule("Registration threshold", thresholdRule)],
      [
        {
          label: "Activity totals",
          heading: ["Activity", "Turnover", "Liable share", "Liable turnover"],
          rows: result.breakdown.map((row) => [
            ssclOptions[row.activity],
            row.turnover.toFixed(2),
            formatRate(row.share),
            row.liableTurnover.toFixed(2),
          ]),
        },
        {
          label: "Sales lines",
          heading: ["Document", "Date", "Activity", "Description", "Customer", "Turnover"],
          rows: lines.map((row) => [
            row.number,
            row.date,
            ssclOptions[row.activity],
            row.description,
            row.customer,
            String(row.amount),
          ]),
        },
      ],
    );
  }
  if (tax === "WHT") {
    const view = await loadWhtMonth(slug, start.slice(0, 7));
    if (view.rows.some((row) => row.wht.gt(0) && !row.due))
      throw new BusinessDocumentError(
        "One or more withholding deductions have unverified remittance rules.",
      );
    return makeSnapshot(
      view.currency,
      [
        ["Tax withheld", whtPaymentTotal(view.rows.map((row) => row.wht.toFixed(2))).toFixed(2)],
        ["Outstanding remittance", view.outstanding.toFixed(2)],
      ],
      view.rules.map((item) => rule("Withholding tax", item)),
      [
        {
          label: "Supplier payments",
          heading: [
            "Payee",
            "Date",
            "Category",
            "Gross",
            "Rate",
            "Tax withheld",
            "Net paid",
            "Due date",
            "Certificate",
            "Remittance reference",
          ],
          rows: view.rows.map((row) => [
            row.party.name,
            whtIso(row.paymentDate),
            row.label,
            row.gross.toFixed(2),
            formatRate(row.rate.toFixed(4)),
            row.wht.toFixed(2),
            row.net.toFixed(2),
            row.due ?? "",
            row.certificateNo ?? "",
            row.remittedInPayment?.reference ?? "",
          ]),
        },
      ],
    );
  }
  const view = await loadCit(slug, start.slice(0, 4));
  const { result, rateRule, dateRule, penaltyRule } = view;
  const row = result?.breakdown[0];
  if (!result || !row || !rateRule)
    throw new BusinessDocumentError(
      view.notice ?? "Resolve the pending corporate tax figures before review.",
    );
  return makeSnapshot(
    view.currency,
    [
      ["Profit source", view.audited ? "Audited statements" : "Posted documents"],
      ["Sector", row.sectorCode],
      ["Accounting profit", row.accountingProfit.toFixed(2)],
      ["Add-backs", row.addBacks.toFixed(2)],
      ["Deductions", row.deductions.toFixed(2)],
      ["Exempt income", row.exemptIncome.toFixed(2)],
      ["Taxable income", row.taxableIncome.toFixed(2)],
      ["Loss carried forward", row.lossCarriedForward.toFixed(2)],
      ["Sector rate", formatRate(row.rate)],
      ["Tax before credits", result.grossTax.toFixed(2)],
      ["Withholding credit", view.withholding.credit.toFixed(2)],
      ["Instalments paid", view.instalments.toFixed(2)],
      ["Net balance", result.balancePayable.toFixed(2)],
      ["Instalment dates", view.dueDates?.join(", ") ?? "Need verification"],
    ],
    [
      rule("Corporate tax rates", rateRule),
      ...(dateRule ? [rule("Instalment dates", dateRule)] : []),
      ...(penaltyRule ? [rule("Late instalment notice", penaltyRule)] : []),
    ],
    [
      {
        label: "Profit inputs",
        heading: ["Source", "Amount", "Deductibility", "Deductible %"],
        rows: view.audited
          ? [["Audited accounting profit", view.audited.amount.toFixed(2), "", ""]]
          : [
              ["Posted sales", view.revenue, "", ""],
              ...view.costs
                .map((item) => [
                  "Posted cost",
                  item.amount,
                  item.deductibility,
                  item.deductiblePct ?? "",
                ])
                .sort((a, b) => a.join().localeCompare(b.join())),
            ],
      },
      {
        label: "Adjustments",
        heading: ["Type", "Reason", "Amount"],
        rows: view.adjustments
          .filter((item) => !item.kind.includes("AUDITED_PROFIT"))
          .map((item) => [item.kind, item.description, item.amount.toFixed(2)]),
      },
      {
        label: "Withholding certificates",
        heading: ["Payer", "Certificate", "Date", "Credit"],
        rows: view.withholding.certificates.map((item) => [
          item.party.name,
          item.certificateNo ?? "",
          item.paymentDate,
          item.wht,
        ]),
      },
      {
        label: "Instalments",
        heading: ["Reference", "Date", "Amount"],
        rows: view.payments.map((item) => [
          item.reference ?? "",
          whtIso(item.paidOn),
          item.amount.toFixed(2),
        ]),
      },
    ],
  );
}
