import { d, roundMoney, sum, ZERO } from "@/lib/money";
import { RuleNeedsVerification } from "@/lib/rules/errors";
import type { RuleParams, VatTreatment } from "@/lib/rules/schemas";
import { addMonths, inRange, type DateRange } from "./dates";
import { vatDueDates } from "./deadlines";
import type { Amount } from "./thresholds";

export function computeVatLine(
  line: { amount: Amount; treatment: VatTreatment; pricesIncludeVat: boolean },
  rule: RuleParams<"LK_VAT_STANDARD">,
) {
  const amount = d(line.amount);
  const rate = d(line.treatment === "STANDARD" ? rule.standardRate : rule.zeroRate);
  const vat = line.pricesIncludeVat ? amount.times(rate).div(rate.plus(1)) : amount.times(rate);
  const net = line.pricesIncludeVat ? amount.minus(vat) : amount;

  // Keep full precision through the lines and round once on the document.
  return { net, vat, gross: net.plus(vat), rate };
}

export function computeVatDocument(
  lines: Omit<Parameters<typeof computeVatLine>[0], "pricesIncludeVat">[],
  rule: RuleParams<"LK_VAT_STANDARD">,
  pricesIncludeVat: boolean,
) {
  const breakdown = lines.map((line) => computeVatLine({ ...line, pricesIncludeVat }, rule));
  const vat = roundMoney(sum(breakdown.map((line) => line.vat)));
  if (pricesIncludeVat) {
    const gross = roundMoney(sum(breakdown.map((line) => line.gross)));
    return { breakdown, net: gross.minus(vat), vat, gross };
  }
  const net = roundMoney(sum(breakdown.map((line) => line.net)));
  return { breakdown, net, vat, gross: net.plus(vat) };
}

type Status = "DRAFT" | "POSTED" | "VOID";
type PostedSale = { id: string; status: Status; taxPoint: string; vat: Amount };
type Purchase = {
  id: string;
  status: Status;
  invoiceDate: string;
  isImport: boolean;
  customsDeclDate?: string | null;
  claimedInPeriodId?: string | null;
  lines: { id: string; vat: Amount; inputVatStatus: "CLAIMABLE" | "NOT_CLAIMABLE" | "APPORTION" }[];
};

export function computeVatRecoveryRatio(
  totals: { taxableSupplies: Amount; totalSupplies: Amount },
  rule?: RuleParams<"LK_VAT_APPORTIONMENT">,
) {
  const total = d(totals.totalSupplies);
  const taxable = d(totals.taxableSupplies);
  if (
    rule?.apportionmentMethod !== "TURNOVER_RATIO" ||
    total.lte(0) ||
    taxable.lt(0) ||
    taxable.gt(total)
  ) {
    throw new RuleNeedsVerification("VAT apportionment");
  }
  return taxable.div(total);
}

export function computeVatPeriod(input: {
  sales: PostedSale[];
  purchases: Purchase[];
  period: DateRange & { id: string };
  filingDate: string;
  rule: RuleParams<"LK_VAT_INPUT_CREDIT_LIMITS"> & RuleParams<"LK_VAT_DEADLINES">;
  recovery?: Parameters<typeof computeVatRecoveryRatio>[0] & {
    rule: RuleParams<"LK_VAT_APPORTIONMENT">;
  };
}) {
  const { period, rule } = input;
  const sales = input.sales.filter(
    (sale) => sale.status === "POSTED" && inRange(sale.taxPoint, period),
  );
  const outputVat = roundMoney(sum(sales.map((sale) => sale.vat)));
  const purchases = input.purchases
    .filter((purchase) => purchase.status === "POSTED" && purchase.invoiceDate <= period.end)
    .flatMap((purchase) => {
      const date = purchase.isImport ? purchase.customsDeclDate : purchase.invoiceDate;
      if (!date) throw new RuleNeedsVerification("Missing customs declaration date");
      if (date > period.end) return [];
      const deadline = addMonths(
        date,
        purchase.isImport ? rule.inputCreditLimitMonthsImport : rule.inputCreditLimitMonthsLocal,
      );
      const claimedElsewhere =
        purchase.claimedInPeriodId && purchase.claimedInPeriodId !== period.id;
      const expired = deadline < period.end || deadline < input.filingDate;

      const lines = purchase.lines.map((line) => {
        const status = claimedElsewhere
          ? "CLAIMED_ELSEWHERE"
          : line.inputVatStatus === "NOT_CLAIMABLE"
            ? "NOT_CLAIMABLE"
            : expired
              ? "EXPIRED"
              : line.inputVatStatus;
        let inputVat = ZERO;
        if (status === "CLAIMABLE") inputVat = d(line.vat);
        if (status === "APPORTION") {
          if (!input.recovery) throw new RuleNeedsVerification("VAT apportionment");
          inputVat = d(line.vat).times(
            computeVatRecoveryRatio(input.recovery, input.recovery.rule),
          );
        }
        return { ...line, status, inputVat };
      });
      return [
        {
          id: purchase.id,
          deadline,
          lines,
          inputVat: roundMoney(sum(lines.map((line) => line.inputVat))),
        },
      ];
    });
  const inputClaimable = sum(purchases.map((purchase) => purchase.inputVat));
  const netVat = outputVat.minus(inputClaimable);
  const status = netVat.gt(0) ? "PAYABLE" : netVat.lt(0) ? "EXCESS" : "NIL";
  return {
    outputVat,
    inputClaimable,
    netVat,
    status,
    sales,
    purchases,
    ...vatDueDates(period.end, rule),
  };
}

// These decisions require verified rules before a caller can derive tax points or disposal of an excess.
export function deriveVatTaxPoint(): never {
  throw new RuleNeedsVerification("VAT tax point");
}

export function classifyVatExcess(): never {
  throw new RuleNeedsVerification("VAT refund or carry-forward");
}

export function vatBaseIncludesSscl(): never {
  throw new RuleNeedsVerification("VAT and SSCL interaction");
}
