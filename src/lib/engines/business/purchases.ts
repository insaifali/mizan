import { roundMoney, sum } from "@/lib/money";
import type { Amount } from "./thresholds";

/** VAT on purchases is transcribed from the supplier document. Eligibility is evaluated by the VAT engine. */
export function sumPurchaseDocument(lines: { net: Amount; vat: Amount }[]) {
  const net = roundMoney(sum(lines.map((line) => line.net)));
  const vat = roundMoney(sum(lines.map((line) => line.vat)));
  return { net, vat, gross: net.plus(vat) };
}
