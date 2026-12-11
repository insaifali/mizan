import { d, roundMoney, sum, ZERO } from "@/lib/money";
import type { RuleParams } from "@/lib/rules/schemas";
import { computeVatDocument } from "./vat";

type Line = {
  quantity: string;
  unitPrice: string;
  vatTreatment: Parameters<typeof computeVatDocument>[0][number]["treatment"];
};

export function computeSalesTotals(
  lines: Line[],
  rule: RuleParams<"LK_VAT_STANDARD">,
  pricesIncludeVat: boolean,
  isCreditNote: boolean,
) {
  const calculated = computeVatDocument(
    lines.map((line) => {
      const amount = d(line.quantity).times(line.unitPrice);
      return { amount: isCreditNote ? amount.negated() : amount, treatment: line.vatTreatment };
    }),
    rule,
    pricesIncludeVat,
  );

  const rawNet = sum(calculated.breakdown.map((line) => line.net));
  let runningNet = ZERO;
  let allocatedNet = ZERO;
  let runningVat = ZERO;
  const breakdown = calculated.breakdown.map((line) => {
    const previousNet = allocatedNet;
    const previousVat = roundMoney(runningVat);
    runningNet = runningNet.plus(line.net);
    runningVat = runningVat.plus(line.vat);
    // For inclusive prices, the rounded document net is gross minus VAT.
    // Allocate that net proportionally so positive lines cannot get a negative net.
    allocatedNet =
      pricesIncludeVat && !rawNet.isZero()
        ? roundMoney(runningNet.times(calculated.net).div(rawNet))
        : roundMoney(runningNet);
    return {
      vat: roundMoney(runningVat).minus(previousVat),
      rate: line.rate,
      net: allocatedNet.minus(previousNet),
    };
  });
  return { net: calculated.net, vat: calculated.vat, gross: calculated.gross, breakdown };
}
