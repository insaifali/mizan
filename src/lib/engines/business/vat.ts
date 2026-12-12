import { d, roundMoney, sum, ZERO, type Decimal } from "@/lib/money";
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

export type VatInputStatus =
  | Purchase["lines"][number]["inputVatStatus"]
  | "CLAIMED_ELSEWHERE"
  | "EXPIRED"
  | "UNALLOCATED"
  | "APPORTION_PENDING"
  | "MISSING_CUSTOMS";

type PurchaseResult = {
  id: string;
  deadline: string | null;
  inputVat: Decimal;
  lines: (Purchase["lines"][number] & { status: VatInputStatus; inputVat: Decimal })[];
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
  // Schedules can show pending lines without treating their provisional net as final.
  listUnallocated?: boolean;
  listPendingApportionment?: boolean;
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
  let recoveryRatio: ReturnType<typeof d> | undefined;
  if (input.recovery) {
    try {
      recoveryRatio = computeVatRecoveryRatio(input.recovery, input.recovery.rule);
    } catch (error) {
      if (!(error instanceof RuleNeedsVerification) || !input.listPendingApportionment) throw error;
    }
  }
  const purchases = input.purchases
    .filter((purchase) => purchase.status === "POSTED")
    .flatMap<PurchaseResult>((purchase) => {
      const date = purchase.isImport ? purchase.customsDeclDate : purchase.invoiceDate;
      if (purchase.invoiceDate > period.end) return [];
      const claimedElsewhere =
        purchase.claimedInPeriodId && purchase.claimedInPeriodId !== period.id;
      if (!date) {
        if (!input.listPendingApportionment)
          throw new RuleNeedsVerification("Missing customs declaration date");
        return [
          {
            id: purchase.id,
            deadline: null,
            inputVat: ZERO,
            lines: purchase.lines.map((line) => ({
              ...line,
              status: claimedElsewhere
                ? "CLAIMED_ELSEWHERE"
                : line.inputVatStatus === "NOT_CLAIMABLE" || d(line.vat).isZero()
                  ? "NOT_CLAIMABLE"
                  : "MISSING_CUSTOMS",
              inputVat: ZERO,
            })),
          },
        ];
      }
      if (date > period.end) return [];
      const deadline = addMonths(
        date,
        purchase.isImport ? rule.inputCreditLimitMonthsImport : rule.inputCreditLimitMonthsLocal,
      );
      const expired = deadline < period.end || deadline < input.filingDate;

      let unroundedTotal = ZERO;
      let roundedTotal = ZERO;
      const lines = purchase.lines.map((line) => {
        const unallocated =
          input.listUnallocated &&
          !purchase.claimedInPeriodId &&
          date < period.start &&
          purchase.invoiceDate < period.start;
        const status: VatInputStatus = claimedElsewhere
          ? "CLAIMED_ELSEWHERE"
          : line.inputVatStatus === "NOT_CLAIMABLE" || d(line.vat).isZero()
            ? "NOT_CLAIMABLE"
            : expired
              ? "EXPIRED"
              : unallocated
                ? "UNALLOCATED"
                : line.inputVatStatus === "APPORTION" &&
                    !recoveryRatio &&
                    input.listPendingApportionment
                  ? "APPORTION_PENDING"
                  : line.inputVatStatus;
        let inputVat = ZERO;
        if (status === "CLAIMABLE") inputVat = d(line.vat);
        if (status === "APPORTION") {
          if (!recoveryRatio) throw new RuleNeedsVerification("VAT apportionment");
          inputVat = d(line.vat).times(recoveryRatio);
        }
        unroundedTotal = unroundedTotal.plus(inputVat);
        const nextRoundedTotal = roundMoney(unroundedTotal);
        const roundedInputVat = nextRoundedTotal.minus(roundedTotal);
        roundedTotal = nextRoundedTotal;
        return { ...line, status, inputVat: roundedInputVat };
      });
      return [
        {
          id: purchase.id,
          deadline,
          lines,
          inputVat: roundedTotal,
        },
      ];
    });
  const inputClaimable = sum(purchases.map((purchase) => purchase.inputVat));
  const hasPending = purchases.some(({ lines }) =>
    lines.some(({ status }) => status === "APPORTION_PENDING" || status === "MISSING_CUSTOMS"),
  );
  const expiredVat = roundMoney(
    sum(
      purchases.flatMap(({ lines }) =>
        lines.filter((line) => line.status === "EXPIRED").map((line) => line.vat),
      ),
    ),
  );
  const netVat = outputVat.minus(inputClaimable);
  const status = netVat.gt(0) ? "PAYABLE" : netVat.lt(0) ? "EXCESS" : "NIL";
  return {
    outputVat,
    hasPending,
    recoveryRatio,
    inputClaimable,
    expiredVat,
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

export function vatRecoveryTurnover(lines: { net: Amount; treatment: VatTreatment }[]) {
  return {
    taxableSupplies: sum(
      lines
        .filter((line) => line.treatment === "STANDARD" || line.treatment === "ZERO_RATED")
        .map((line) => line.net),
    ),
    totalSupplies: sum(
      lines.filter((line) => line.treatment !== "OUT_OF_SCOPE").map((line) => line.net),
    ),
  };
}
