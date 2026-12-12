import { describe, expect, it } from "vitest";
import { sriLankaBusinessRules } from "../../../../../prisma/business-rules";
import { ruleSchemas, type RuleCode, type RuleParams } from "@/lib/rules/schemas";
import { computeCapitalAllowances } from "../capital-allowances";
import { citInstalmentSchedule, computeCit, computeInstalments } from "../cit";
import { buildDeadlines, obligationStatus } from "../deadlines";
import { computeSsclPeriod, classifySsclExemption } from "../sscl";
import { monitorVatRegistration, thresholdStatus } from "../thresholds";
import {
  classifyVatExcess,
  computeVatDocument,
  computeVatLine,
  computeVatPeriod,
  computeVatRecoveryRatio,
  deriveVatTaxPoint,
  vatBaseIncludesSscl,
} from "../vat";
import {
  computeWhtPayment,
  sumWhtCredits,
  whtAssessmentYear,
  whtReceiptAmounts,
  whtRemittanceDue,
} from "../wht";

function params<C extends RuleCode>(code: C): RuleParams<C> {
  const row = sriLankaBusinessRules.find((candidate) => candidate.code === code);
  if (row?.status !== "ENACTED") throw new Error(`Missing enacted fixture for ${code}`);
  return ruleSchemas[code].parse(row.params) as RuleParams<C>;
}

const month = { id: "nov", start: "2026-11-01", end: "2026-11-30" };
const quarter = { start: "2026-10-01", end: "2026-12-31" };
const ya = { start: "2026-04-01", end: "2027-03-31" };
const vatRates = params("LK_VAT_STANDARD");
const claimRule = { ...params("LK_VAT_INPUT_CREDIT_LIMITS"), ...params("LK_VAT_DEADLINES") };
const ssclRule = { ...params("LK_SSCL"), ...params("LK_SSCL_REGISTRATION") };
const wht = params("LK_WHT");
const cit = params("LK_CIT");
const schedule = params("LK_CIT_INSTALMENT_DATES");

function sale(vat: string, id = "sale") {
  return { id, vat, taxPoint: month.start, status: "POSTED" as const };
}

function purchase(vat: string, invoiceDate = month.start) {
  return {
    id: "purchase",
    invoiceDate,
    status: "POSTED" as const,
    isImport: false,
    lines: [{ id: "input", vat, inputVatStatus: "CLAIMABLE" as const }],
  };
}

function vatPeriod(
  sales: Parameters<typeof computeVatPeriod>[0]["sales"] = [],
  purchases: Parameters<typeof computeVatPeriod>[0]["purchases"] = [],
  filingDate = "2026-12-15",
) {
  return computeVatPeriod({ sales, purchases, filingDate, period: month, rule: claimRule });
}

describe("VAT worked examples", () => {
  it("V1 returns LKR 900,000 payable", () => {
    const result = vatPeriod([sale("1800000")], [purchase("900000")]);
    expect(
      [result.outputVat, result.inputClaimable, result.netVat].map((n) => n.toFixed(2)),
    ).toEqual(["1800000.00", "900000.00", "900000.00"]);
    expect(result.status).toBe("PAYABLE");
  });

  it("V2 extracts VAT from LKR 118,000 inclusive", () => {
    const row = computeVatLine(
      { amount: "118000", treatment: "STANDARD", pricesIncludeVat: true },
      vatRates,
    );
    expect(row.net.toFixed(2)).toBe("100000.00");
    expect(row.vat.toFixed(2)).toBe("18000.00");
  });

  it("V3 reports the excess from zero-rated exports", () => {
    const row = computeVatLine(
      { amount: "4000000", treatment: "ZERO_RATED", pricesIncludeVat: false },
      vatRates,
    );
    const result = vatPeriod([sale(row.vat.toString())], [purchase("360000")]);
    expect(result.status).toBe("EXCESS");
    expect(result.netVat.toFixed(2)).toBe("-360000.00");
  });

  it("V4 lists input VAT past the 12-month limit", () => {
    const result = vatPeriod([], [purchase("900", "2025-10-15")]);
    expect(result.inputClaimable.toFixed(2)).toBe("0.00");
    expect(result.purchases[0].lines[0].status).toBe("EXPIRED");
  });

  it("V5 uses the customs declaration date and the 24-month limit", () => {
    const result = vatPeriod(
      [],
      [{ ...purchase("900", "2024-10-01"), isImport: true, customsDeclDate: "2025-01-10" }],
    );
    expect(result.inputClaimable.toFixed(2)).toBe("900.00");
  });

  it("V6 accounts for the negative credit note once", () => {
    const result = vatPeriod([sale("1800000"), sale("-180000", "credit")], [purchase("900000")]);
    expect([result.outputVat.toFixed(2), result.netVat.toFixed(2)]).toEqual([
      "1620000.00",
      "720000.00",
    ]);
  });

  it("V7 preserves VAT from the rule used at each tax point", () => {
    const line = { amount: "100", treatment: "STANDARD", pricesIncludeVat: false } as const;
    const before = computeVatLine(line, { ...vatRates, standardRate: "0.10" });
    const after = computeVatLine(line, { ...vatRates, standardRate: "0.20" });
    const result = vatPeriod([
      sale(before.vat.toString()),
      { ...sale(after.vat.toString(), "next"), taxPoint: "2026-11-02" },
    ]);
    expect(result.sales.map((row) => row.vat)).toEqual(["10", "20"]);
    expect(result.outputVat.toString()).toBe("30");
  });

  it("V8 returns separate payment and return dates", () => {
    expect(vatPeriod()).toMatchObject({
      paymentDue: "2026-12-20",
      returnDue: "2026-12-31",
      status: "NIL",
    });
  });
});

describe("VAT boundaries and unverified provisions", () => {
  it("rounds half-up once across the document, including credit notes", () => {
    const line = { amount: "0.03", treatment: "STANDARD" } as const;
    const rows = [line, line];
    expect(computeVatDocument(rows, vatRates, false).vat.toFixed(2)).toBe("0.01");
    expect(
      computeVatDocument(
        rows.map((item) => ({ ...item, amount: "-0.03" })),
        vatRates,
        false,
      ).vat.toFixed(2),
    ).toBe("-0.01");
  });

  it("honours the exact input credit deadline and rejects late filing", () => {
    const rows = [purchase("42", "2025-11-30")];
    expect(vatPeriod([], rows, "2026-11-30").inputClaimable.toString()).toBe("42");
    expect(vatPeriod([], rows, "2026-12-01").purchases[0].lines[0].status).toBe("EXPIRED");
  });

  it("skips drafts and rejects a claim assigned to another period", () => {
    expect(
      vatPeriod(
        [{ ...sale("9"), status: "DRAFT" }],
        [{ ...purchase("10"), claimedInPeriodId: "oct" }],
      ),
    ).toMatchObject({ status: "NIL", purchases: [{ lines: [{ status: "CLAIMED_ELSEWHERE" }] }] });
  });

  it("blocks a missing customs date or apportionment rule", () => {
    expect(() => vatPeriod([], [{ ...purchase("99"), isImport: true }])).toThrow(
      "Rule needs verification",
    );
    expect(() => computeVatRecoveryRatio({ taxableSupplies: "10", totalSupplies: "20" })).toThrow(
      "Rule needs verification",
    );
    expect(
      computeVatRecoveryRatio(
        { taxableSupplies: "10", totalSupplies: "20" },
        { apportionmentMethod: "TURNOVER_RATIO" },
      ).toString(),
    ).toBe("0.5");
  });

  it.each([deriveVatTaxPoint, classifyVatExcess, vatBaseIncludesSscl])(
    "blocks unverified VAT decisions",
    (fn) => {
      expect(fn).toThrow("Rule needs verification");
    },
  );
  it.todo("Verify the statutory tax point and treatment of advances");
  it.todo("Verify the official VAT apportionment method and qualifying supplies");
  it.todo("Verify whether SSCL is included in the VAT base");
  it.todo("Verify when excess VAT is refunded or carried forward");
});

describe("SSCL worked examples", () => {
  type Inputs = Parameters<typeof computeSsclPeriod>[0];
  const row = (activity: Inputs[number]["activity"], amount: string): Inputs[number] => ({
    id: activity,
    date: quarter.start,
    activity,
    amount,
    status: "POSTED",
  });

  it.each([
    ["S1 manufacturer", [row("MANUFACTURE", "12000000")], "10200000", "255000", "EXCEEDED", "0"],
    ["S2 retail", [row("WHOLESALE_RETAIL", "12000000")], "6000000", "150000", "EXCEEDED", "0"],
    ["S3 services", [row("SERVICE", "8000000")], "8000000", "200000", "WARN_80", "0"],
    [
      "S4 mixed and exempt",
      [row("SERVICE", "4000000"), row("WHOLESALE_RETAIL", "6000000"), row("EXEMPT", "2000000")],
      "7000000",
      "175000",
      "EXCEEDED",
      "2000000",
    ],
    [
      "S5 registered distributor",
      [row("DISTRIBUTOR", "10000000")],
      "2500000",
      "62500",
      "EXCEEDED",
      "0",
    ],
  ] as const)("%s", (_, rows, liable, levy, status, exempt) => {
    const result = computeSsclPeriod([...rows], quarter, ssclRule);
    expect(result.liableTurnover.toString()).toBe(liable);
    expect(result.levy.toString()).toBe(levy);
    expect(result.threshold).toBe(status);
    expect(result.exemptTurnover.toString()).toBe(exempt);
  });

  it("keeps excluded lines visible and subtracts posted credit notes only in their quarter", () => {
    const result = computeSsclPeriod(
      [
        row("WHOLESALE_RETAIL", "12000000"),
        { ...row("WHOLESALE_RETAIL", "-1000000"), id: "credit" },
        row("NOT_APPLICABLE", "100"),
        row("EXEMPT", "200"),
        { ...row("SERVICE", "1000000"), status: "VOID" },
        { ...row("SERVICE", "1000000"), status: "DRAFT" },
        { ...row("SERVICE", "1000000"), date: "2026-09-30" },
      ],
      quarter,
      ssclRule,
    );
    expect(result.relevantTurnover.toString()).toBe("11000000");
    expect(result.levy.toString()).toBe("137500");
    expect(result.threshold).toBe("EXCEEDED");
    expect(result.exempt.map((sale) => sale.id)).toEqual(["EXEMPT"]);
    expect(result.notApplicableTurnover.toString()).toBe("100");
  });

  it("estimates the levy independently of an unverified registration threshold", () => {
    const result = computeSsclPeriod([row("SERVICE", "4000000")], quarter, params("LK_SSCL"));
    expect(result.levy.toString()).toBe("100000");
    expect(result.threshold).toBeNull();
  });

  it("rejects unverified automatic exemption classification", () => {
    expect(classifySsclExemption).toThrow("Rule needs verification");
  });
  it.todo("Verify the First Schedule exemptions, including vehicle and petroleum changes");
  it.todo("Verify the SSCL payment and filing schedule");
});

describe("WHT worked examples", () => {
  it.each([
    ["W1 dividend", "DIVIDEND", "1000000", true, "150000", "850000"],
    ["W2 interest", "INTEREST", "500000", true, "50000", "450000"],
    ["W3 non-resident royalty", "NON_RESIDENT_ROYALTY", "2000000", false, "280000", "1720000"],
  ] as const)("%s", (_, category, gross, resident, tax, net) => {
    const row = computeWhtPayment(
      { category, gross, resident, individual: true, paymentDate: "2026-09-03" },
      wht,
    );
    expect(row.wht.toString()).toBe(tax);
    expect(row.net.toString()).toBe(net);
    expect(row.certificateRequired).toBe(true);
  });

  it("blocks a monthly threshold even if a draft parameter is supplied", () => {
    const payment = {
      gross: "1",
      category: "DIVIDEND",
      resident: true,
      individual: true,
      paymentDate: "2026-09-03",
    };
    const category = wht.categories.find((row) => row.key === payment.category)!;
    expect(() =>
      computeWhtPayment(payment, { ...wht, categories: [{ ...category, monthlyThreshold: "10" }] }),
    ).toThrow("Rule needs verification");
  });

  it("checks the payee's monthly total only when the enacted rule supplies the threshold method", () => {
    const category = wht.categories[0];
    const rule = {
      ...wht,
      categories: [
        {
          ...category,
          rate: "0.10",
          monthlyThreshold: "100",
          thresholdMethod: "ABOVE_MONTHLY_THRESHOLD_CURRENT_GROSS" as const,
        },
      ],
    };
    const payment = {
      gross: "40",
      category: category.key,
      resident: true,
      individual: true,
      paymentDate: "2026-09-03",
    };
    expect(computeWhtPayment({ ...payment, priorMonthlyGross: "60" }, rule).wht.toString()).toBe(
      "0",
    );
    expect(computeWhtPayment({ ...payment, priorMonthlyGross: "60.01" }, rule).wht.toString()).toBe(
      "4",
    );
    expect(() => computeWhtPayment(payment, rule)).toThrow("Rule needs verification");
  });

  it("uses the amounts on a received certificate and derives the April–March assessment year", () => {
    const receipt = whtReceiptAmounts("988.45", "100");
    expect(receipt?.net.toFixed(2)).toBe("888.45");
    expect(whtReceiptAmounts("50", "60")).toBeNull();
    expect(whtAssessmentYear("2027-03-31")).toEqual(ya);
    expect(whtAssessmentYear("2027-04-01").start).toBe("2027-04-01");
  });

  it.todo("W4 Verify the circular's below-threshold resident service fee example");
  it.todo("W5 Verify the circular's same-payee payments crossing the threshold");

  it("W6 groups September deductions under the October 15 deadline", () => {
    expect(["03", "18", "30"].map((day) => whtRemittanceDue(`2026-09-${day}`, wht))).toEqual([
      "2026-10-15",
      "2026-10-15",
      "2026-10-15",
    ]);
  });

  it("W7 credits only incoming certificates in the year of assessment", () => {
    const entry = {
      direction: "DEDUCTED_FROM_US",
      paymentDate: ya.start,
      certificateNo: "CERT-1",
      wht: "120000",
    } as const;
    const { credit } = sumWhtCredits(
      [
        entry,
        { ...entry, certificateNo: "CERT-2", paymentDate: ya.end, wht: "200000" },
        { ...entry, certificateNo: null },
        { ...entry, paymentDate: "2027-04-01" },
        { ...entry, direction: "DEDUCTED_BY_US" },
      ],
      ya,
    );
    expect(credit.toString()).toBe("320000");
  });
});

describe("CIT worked examples", () => {
  function annual(
    revenue: string,
    opts: {
      sectorCode?: string;
      wht?: string;
      instalments?: string;
      expense?: Parameters<typeof computeCit>[0]["streams"][number]["figures"]["expenses"][number];
    } = {},
  ) {
    return computeCit({
      ya,
      entityType: "COMPANY",
      rule: cit,
      credits: { wht: opts.wht ?? "0", instalments: opts.instalments ?? "0" },
      streams: [
        {
          sectorCode: opts.sectorCode ?? "STANDARD",
          figures: { revenue, expenses: opts.expense ? [opts.expense] : [] },
        },
      ],
    });
  }
  it("C1 calculates tax on LKR 12M", () =>
    expect(annual("12000000").grossTax.toString()).toBe("3600000"));
  it("applies recorded adjustments and credits to the audited basis", () => {
    const result = computeCit({
      ya,
      entityType: "COMPANY",
      rule: cit,
      streams: [
        {
          sectorCode: "STANDARD",
          figures: { revenue: "20", expenses: [], accountingProfit: "10000" },
          adjustments: [
            { kind: "ADD_BACK", amount: "1000" },
            { kind: "DEDUCTION", amount: "2000" },
            { kind: "EXEMPT_INCOME", amount: "1000" },
          ],
        },
      ],
      credits: { wht: "100", instalments: "200" },
    });
    expect(result.breakdown[0].accountingProfit.toFixed(2)).toBe("10000.00");
    expect(result.taxableIncome.toFixed(2)).toBe("8000.00");
    expect(result.balancePayable.toFixed(2)).toBe("2100.00");
  });

  it("C2 deducts WHT and instalments", () =>
    expect(
      annual("12000000", { wht: "320000", instalments: "2000000" }).balancePayable.toString(),
    ).toBe("1280000"));
  it("C3 applies the verified qualifying sector rate", () =>
    expect(annual("10000000", { sectorCode: "LIQUOR_TOBACCO_GAMING" }).grossTax.toString()).toBe(
      "4500000",
    ));
  it("C4 records a current-year loss and zero tax", () => {
    const result = annual("0", { expense: { amount: "2000000", deductibility: "FULL" } });
    expect(result.taxableIncome.toString()).toBe("0");
    expect(result.lossCarriedForward.toString()).toBe("2000000");
    expect(result.grossTax.toString()).toBe("0");
  });
  it("C5 adds back the full non-deductible expense", () =>
    expect(
      annual("12000000", {
        expense: { amount: "500000", deductibility: "NONE" },
      }).breakdown[0].addBacks.toString(),
    ).toBe("500000"));
  it("C6 lists the four verified instalment dates", () =>
    expect(citInstalmentSchedule(ya, schedule)).toEqual([
      "2026-08-15",
      "2026-11-15",
      "2027-02-15",
      "2027-05-15",
    ]));
  it("blocks capital allowances and the instalment formula", () => {
    expect(() => computeCapitalAllowances({ ya, assets: [] })).toThrow("Rule needs verification");
    expect(() => computeInstalments({ ya, precedingYearLiability: "0" })).toThrow(
      "Rule needs verification",
    );
    expect(() => annual("100", { sectorCode: "OTHER" })).toThrow("Rule needs verification");
  });
  it("adds back only the non-deductible portion of a partial expense", () => {
    const result = annual("1000", {
      expense: { amount: "100", deductibility: "PARTIAL", deductiblePct: "35" },
    });
    expect(result.breakdown[0].addBacks.toString()).toBe("65");
    expect(result.taxableIncome.toString()).toBe("965");
  });
  it("rejects capital allowances, loss claims and cross-stream offsets without a verified method", () => {
    const stream = { sectorCode: "STANDARD", figures: { revenue: "100", expenses: [] } };
    const context = {
      ya,
      entityType: "COMPANY" as const,
      rule: cit,
      credits: { wht: "0", instalments: "0" },
    };
    expect(() =>
      computeCit({ ...context, streams: [{ ...stream, capitalAllowances: ["1"] }] }),
    ).toThrow("CIT capital allowances");
    expect(() =>
      computeCit({
        ...context,
        streams: [{ ...stream, adjustments: [{ kind: "LOSS_BF", amount: "1" }] }],
      }),
    ).toThrow("CIT loss set-off");
    expect(() =>
      computeCit({
        ...context,
        streams: [
          stream,
          {
            sectorCode: "LIQUOR_TOBACCO_GAMING",
            figures: { revenue: "0", expenses: [{ amount: "1", deductibility: "FULL" }] },
          },
        ],
      }),
    ).toThrow("CIT loss allocation across income streams");
  });
  it.todo("C7+ Verify each worked example in re-revised SEC/2026/E/06");
  it.todo("C7+ Verify the circular's case with no preceding-year taxable income");
  it.todo(
    "Verify capital allowance asset classes, part years, and disposals against the Second Schedule",
  );
  it.todo("Verify concessionary CIT rates and income qualification");
  it.todo("Verify the applicable loss set-off limit");
  it.todo("Verify the CIT return deadline and extensions");
});

describe("business thresholds and deadline status", () => {
  it.each([
    ["0", "OK"],
    ["79.99", "OK"],
    ["80", "WARN_80"],
    ["100", "EXCEEDED"],
  ] as const)("evaluates turnover of %s against 100", (amount, status) =>
    expect(thresholdStatus(amount, "100")).toBe(status),
  );
  it("counts posted zero-rated supplies and records the threshold date", () => {
    const row = {
      status: "POSTED",
      treatment: "STANDARD",
      date: month.start,
      amount: "100",
    } as const;
    const result = monitorVatRegistration(
      [
        { ...row, date: "2025-11-30", amount: "1000" },
        row,
        { ...row, treatment: "ZERO_RATED", date: "2026-11-03", amount: "50" },
        { ...row, treatment: "EXEMPT" },
        { ...row, status: "DRAFT" },
      ],
      month,
      month.end,
      { thresholdAnnual: "150", thresholdPerPeriod: "150" },
    );
    expect(result.annual.total.toString()).toBe("150");
    expect(result.period.crossedOn).toBe("2026-11-03");
    expect(result.period.status).toBe("EXCEEDED");
  });
  it("groups same-day credit notes before checking when a threshold was crossed", () => {
    const row = {
      status: "POSTED",
      treatment: "STANDARD",
      date: month.start,
      amount: "100",
    } as const;
    const result = monitorVatRegistration([row, { ...row, amount: "-20" }], month, month.end, {
      thresholdAnnual: "100",
      thresholdPerPeriod: "100",
    });
    expect(result.annual).toMatchObject({ status: "WARN_80", crossedOn: null });
    expect(result.period).toMatchObject({ status: "WARN_80", crossedOn: null });
  });
  it("lists verified deadlines and flags missing obligations", () => {
    const result = buildDeadlines({
      today: "2026-07-14",
      ya,
      vatRegistered: true,
      vatFrequency: "QUARTERLY",
      ssclRegistered: true,
      citApplicable: true,
      whtPaymentDates: ["2026-06-03", "2026-06-18"],
      rules: { vat: claimRule, wht, citInstalments: schedule },
      completedIds: ["wht-2026-06"],
    });
    expect(result.obligations).toHaveLength(13);
    expect(result.obligations[0]).toMatchObject({ status: "DONE", id: "wht-2026-06" });
    expect(result.obligations[1]).toMatchObject({ status: "DUE_SOON", dueDate: "2026-07-20" });
    expect(result.needsVerification).toEqual([
      "SSCL payment and return deadlines",
      "CIT return deadline",
    ]);
    expect(obligationStatus("2026-07-13", "2026-07-14", false)).toBe("OVERDUE");
    expect(obligationStatus("2026-07-22", "2026-07-14", false)).toBe("UPCOMING");
  });
});

describe("VAT schedule previews", () => {
  it("lists expired and older unallocated credits without counting them in the current period", () => {
    const result = computeVatPeriod({
      sales: [sale("180")],
      purchases: [purchase("25", "2025-10-15"), purchase("20", "2026-10-15"), purchase("30")],
      period: month,
      rule: claimRule,
      filingDate: "2026-12-15",
      listUnallocated: true,
      listPendingApportionment: true,
    });
    expect(result.purchases.map((row) => row.lines[0].status)).toEqual([
      "EXPIRED",
      "UNALLOCATED",
      "CLAIMABLE",
    ]);
    expect([result.expiredVat, result.inputClaimable, result.netVat].map(String)).toEqual([
      "25",
      "30",
      "150",
    ]);
  });

  it("flags apportioned and imported lines that cannot be verified", () => {
    const apportioned = purchase("30");
    const result = computeVatPeriod({
      sales: [],
      purchases: [
        { ...apportioned, lines: [{ ...apportioned.lines[0], inputVatStatus: "APPORTION" }] },
        { ...purchase("20"), isImport: true },
        { ...purchase("20"), isImport: true, claimedInPeriodId: "oct" },
      ],
      period: month,
      rule: claimRule,
      filingDate: "2026-12-15",
      listPendingApportionment: true,
    });
    expect(result.purchases.map((row) => row.lines[0].status)).toEqual([
      "APPORTION_PENDING",
      "MISSING_CUSTOMS",
      "CLAIMED_ELSEWHERE",
    ]);
    expect(result.hasPending).toBe(true);
    expect(result.inputClaimable.isZero()).toBe(true);
  });

  it("reconciles displayed apportioned lines to the rounded input VAT total", () => {
    const original = purchase("0.01");
    const result = computeVatPeriod({
      sales: [],
      purchases: [
        {
          ...original,
          lines: ["a", "b"].map((id) => ({ id, vat: "0.01", inputVatStatus: "APPORTION" })),
        },
      ],
      period: month,
      rule: claimRule,
      filingDate: "2026-12-15",
      recovery: {
        taxableSupplies: "1",
        totalSupplies: "2",
        rule: { apportionmentMethod: "TURNOVER_RATIO" },
      },
    });
    expect(result.inputClaimable.toFixed(2)).toBe("0.01");
    expect(result.purchases[0].lines.map((line) => line.inputVat.toFixed(2))).toEqual([
      "0.01",
      "0.00",
    ]);
  });
});
