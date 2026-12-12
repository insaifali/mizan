import type { Prisma } from "../src/generated/prisma/client";

type Rule = Pick<
  Prisma.TaxRuleSetCreateManyInput,
  "taxType" | "code" | "sourceUrl" | "sourceNote"
> & { effectiveFrom: string; effectiveTo?: string };

const chart = "https://www.ird.gov.lk/en/publications/SitePages/tax_chart_2526.aspx?menuid=1404";
const vatAct =
  "https://www.ird.gov.lk/en/publications/Value%20Added%20Tax_Acts/VAT_Act_No_14-2026_E.PDF";
const vatNotice =
  "https://www.ird.gov.lk/en/Lists/Latest%20News%20%20Notices/Attachments/715/VAT_18092025_25320_E.pdf";
const vatConsolidation =
  "https://www.ird.gov.lk/ta/publications/Value%20Added%20Tax_Acts/VAT_Act_No_14%5BE%5D_2002_%28Consolidation_2025%29.pdf";
const sscl =
  "https://www.ird.gov.lk/en/Type%20of%20Taxes/SitePages/Social%20Security%20Contribution%20Levy%20%28SSCL%29.aspx";
const ssclChange =
  "https://www.ird.gov.lk/en/Lists/Latest%20News%20%20Notices/Attachments/780/PN_SSCL_2026-04_1_E.pdf";
const wht = "https://www.ird.gov.lk/en/publications/Circulars_Circulars/SEC_2026_E_04_E.PDF";
const incomeTax =
  "https://www.ird.gov.lk/en/Type%20of%20Taxes/SitePages/Income%20Tax.aspx?menuid=1201";
const incomeTaxAct =
  "https://www.ird.gov.lk/en/publications/Acts_Income%20Tax_2017/IRA_Cons_Act_-_2025_Changes.pdf";
const instalments = "https://www.ird.gov.lk/en/publications/sitepages/Circulars.aspx?menuid=1506";

function rule(
  { effectiveFrom, effectiveTo, ...fields }: Rule,
  params?: Prisma.InputJsonObject,
): Prisma.TaxRuleSetCreateManyInput {
  return {
    ...fields,
    countryCode: "LK",
    organisationId: null,
    version: 1,
    status: params ? "ENACTED" : "NEEDS_VERIFICATION",
    effectiveFrom: new Date(effectiveFrom + "T00:00:00Z"),
    effectiveTo: effectiveTo ? new Date(effectiveTo + "T00:00:00Z") : null,
    params: params ?? {},
  };
}

// Independent provisions have separate codes so a verified rate cannot certify an
// unverified tax base, formula, exemption, or deadline.
export const sriLankaBusinessRules = [
  rule(
    {
      taxType: "VAT",
      code: "LK_VAT_STANDARD",
      effectiveFrom: "2024-01-01",
      sourceUrl: chart,
      sourceNote:
        "IRD 2025/26 chart, Value Added Tax. Standard and qualifying zero-rated supplies.",
    },
    { standardRate: "0.18", zeroRate: "0" },
  ),
  rule(
    {
      taxType: "VAT",
      code: "LK_VAT_REGISTRATION",
      effectiveFrom: "2024-10-01",
      sourceUrl: chart,
      sourceNote:
        "IRD 2025/26 chart, general VAT registration limits, read with Act 14/2026. The digital-services rules are outside this preset.",
    },
    { thresholdAnnual: "60000000", thresholdPerPeriod: "15000000" },
  ),
  rule(
    {
      taxType: "VAT",
      code: "LK_VAT_DEADLINES",
      effectiveFrom: "2025-09-01",
      sourceUrl: vatNotice,
      sourceNote:
        "IRD payment and return notice for August 2025, read with the VAT Act sections 21 and 26. Dates are for the month after the taxable period.",
    },
    { paymentDueDay: 20, returnDue: "END_OF_NEXT_MONTH" },
  ),
  rule(
    {
      taxType: "VAT",
      code: "LK_VAT_INPUT_CREDIT_LIMITS",
      effectiveFrom: "2025-09-01",
      sourceUrl: vatNotice,
      sourceNote:
        "IRD VAT notice. The local clock starts at invoice date and the import clock at customs declaration date. Both the period-end test and actual filing deadline apply.",
    },
    { inputCreditLimitMonthsLocal: 12, inputCreditLimitMonthsImport: 24 },
  ),
  rule(
    {
      taxType: "VAT",
      code: "LK_VAT_FINANCIAL_SERVICES",
      effectiveFrom: "2026-07-01",
      sourceUrl: vatAct,
      sourceNote:
        "Act 14/2026, section 7. Financial-services regime, outside the standard VAT engine's scope.",
    },
    { rate: "0.205", inScope: false },
  ),
  rule({
    taxType: "VAT",
    code: "LK_VAT_TAX_POINT",
    effectiveFrom: "2024-01-01",
    sourceUrl: vatConsolidation,
    sourceNote:
      "Verify when tax becomes due, including advance payments. An invoice-date-only assumption is insufficient.",
  }),
  rule({
    taxType: "VAT",
    code: "LK_VAT_APPORTIONMENT",
    effectiveFrom: "2024-01-01",
    sourceUrl: vatConsolidation,
    sourceNote:
      "Verify the input VAT recovery method, including the applicable turnover and recovery ratio.",
  }),
  rule({
    taxType: "VAT",
    code: "LK_VAT_SSCL_INTERACTION",
    effectiveFrom: "2024-01-01",
    sourceUrl: vatConsolidation,
    sourceNote: "Verify whether and when the VAT base includes SSCL.",
  }),
  rule({
    taxType: "VAT",
    code: "LK_VAT_EXCESS_TREATMENT",
    effectiveFrom: "2026-07-01",
    sourceUrl: vatAct,
    sourceNote:
      "Verify when excess VAT is refundable or carried forward before computing those outcomes.",
  }),
  rule(
    {
      taxType: "SSCL",
      code: "LK_SSCL",
      effectiveFrom: "2022-10-01",
      sourceUrl: sscl,
      sourceNote:
        "IRD SSCL guide. Ordinary services only. Distributor share requires a registered distributor of a Sri Lankan manufacturer or producer. Exemptions are maintained separately.",
    },
    {
      rate: "0.025",
      liableShare: {
        IMPORT: "1",
        MANUFACTURE: "0.85",
        SERVICE: "1",
        WHOLESALE_RETAIL: "0.5",
        DISTRIBUTOR: "0.25",
      },
    },
  ),
  rule(
    {
      taxType: "SSCL",
      code: "LK_SSCL_REGISTRATION",
      effectiveFrom: "2026-07-01",
      sourceUrl: ssclChange,
      sourceNote:
        "IRD notice PN/SSCL/2026-04/1, paragraph 1. The monetary limits apply to taxable persons other than importers.",
    },
    { thresholdPerQuarter: "9000000", thresholdAnnual: "36000000" },
  ),
  rule({
    taxType: "SSCL",
    code: "LK_SSCL_EXEMPTIONS",
    effectiveFrom: "2022-10-01",
    sourceUrl: ssclChange,
    sourceNote:
      "Verify and version First Schedule exemptions individually, including motor-vehicle resale and petroleum retail.",
  }),
  rule({
    taxType: "SSCL",
    code: "LK_SSCL_DEADLINES",
    effectiveFrom: "2022-10-01",
    sourceUrl: sscl,
    sourceNote: "Verify the applicable return frequency and payment schedule.",
  }),
  rule(
    {
      taxType: "WHT",
      code: "LK_WHT",
      effectiveFrom: "2026-06-08",
      sourceUrl: wht,
      sourceNote:
        "IRD circular SEC/2026/E/04 and the IRD WHT/AIT chart. Domestic rates for the specified categories only. Check exclusions, certificates and applicable treaty relief before applying these rates.",
    },
    {
      categories: [
        { key: "DIVIDEND", label: "Dividend", rate: "0.15", residency: "ANY", payeeType: "ANY" },
        {
          key: "INTEREST",
          label: "Interest or discount",
          rate: "0.10",
          residency: "ANY",
          payeeType: "ANY",
        },
        {
          key: "NON_RESIDENT_ROYALTY",
          label: "Royalty to a non-resident",
          rate: "0.14",
          residency: "NON_RESIDENT",
          payeeType: "ANY",
        },
        {
          key: "NON_RESIDENT_RENT",
          label: "Rent to a non-resident",
          rate: "0.14",
          residency: "NON_RESIDENT",
          payeeType: "ANY",
        },
        {
          key: "NON_RESIDENT_SERVICE_FEE",
          label: "Service fee to a non-resident",
          rate: "0.14",
          residency: "NON_RESIDENT",
          payeeType: "ANY",
        },
        {
          key: "NON_RESIDENT_TRANSPORT_TELECOM",
          label: "Qualifying non-resident transport or telecom",
          rate: "0.02",
          residency: "NON_RESIDENT",
          payeeType: "ANY",
        },
      ],
      remittanceDueDay: 15,
      certificateRequired: true,
    },
  ),
  rule({
    taxType: "WHT",
    code: "LK_WHT_RESIDENT_INDIVIDUAL_SERVICES",
    effectiveFrom: "2026-06-03",
    sourceUrl: wht,
    sourceNote:
      "Verify covered professionals, monthly aggregation, and how withholding applies when a payment crosses the threshold. Covers examples W4 and W5.",
  }),
  rule(
    {
      taxType: "CIT",
      code: "LK_CIT",
      effectiveFrom: "2025-04-01",
      sourceUrl: chart,
      sourceNote:
        "IRD tax chart, Tax Rates for Companies. The special rate covers qualifying betting and gaming income and qualifying manufacture/import and sale of liquor or tobacco. These are rates for company income, not personal or partnership income.",
    },
    {
      rates: [
        { sectorCode: "STANDARD", rate: "0.30" },
        { sectorCode: "LIQUOR_TOBACCO_GAMING", rate: "0.45" },
      ],
    },
  ),
  rule(
    {
      taxType: "CIT",
      code: "LK_CIT_INSTALMENT_DATES",
      effectiveFrom: "2026-04-01",
      sourceUrl: incomeTax,
      sourceNote:
        "IRD Income Tax guide, self-assessment quarterly instalment due dates. The May date falls in the following year of assessment.",
    },
    { instalmentDates: ["08-15", "11-15", "02-15", "05-15"] },
  ),
  rule(
    {
      taxType: "CIT",
      code: "LK_CIT_LATE_INSTALMENT_NOTICE",
      effectiveFrom: "2026-04-01",
      sourceUrl: incomeTaxAct,
      sourceNote:
        "Inland Revenue Act section 179(2). Informational only. Check extensions and the actual unpaid balance before any assessment.",
    },
    { unpaidInstalmentPenaltyRate: "0.10", daysAfterDue: 14, informationalOnly: true },
  ),
  rule({
    taxType: "CIT",
    code: "LK_CIT_CONCESSIONS",
    effectiveFrom: "2026-04-01",
    sourceUrl: incomeTax,
    sourceNote:
      "Verify the relevant statutory conditions, concession or project order for each income stream before use.",
  }),
  rule({
    taxType: "CIT",
    code: "LK_CIT_INSTALMENT_FORMULA",
    effectiveFrom: "2026-04-01",
    sourceUrl: instalments,
    sourceNote:
      "Verify the preceding-year liability computation using the worked examples in the 12 August 2026 re-revised SEC/2026/E/06 circular. Do not assume equal quarters.",
  }),
  rule({
    taxType: "CIT",
    code: "LK_CIT_CAPITAL_ALLOWANCES",
    effectiveFrom: "2026-04-01",
    sourceUrl: incomeTaxAct,
    sourceNote:
      "Verify Second Schedule asset classes, rates, effective dates, part years and disposals.",
  }),
  rule({
    taxType: "CIT",
    code: "LK_CIT_RETURN_DEADLINE",
    effectiveFrom: "2026-04-01",
    sourceUrl: incomeTax,
    sourceNote: "Verify the return deadline and applicable extensions for the year of assessment.",
  }),
  rule({
    taxType: "CIT",
    code: "LK_CIT_LOSS_SET_OFF",
    effectiveFrom: "2026-04-01",
    sourceUrl: incomeTaxAct,
    sourceNote: "Verify statutory limits and conditions for setting off losses brought forward.",
  }),
];
