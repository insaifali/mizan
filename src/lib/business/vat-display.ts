import type { VatInputStatus } from "@/lib/engines/business/vat";

const formatter = new Intl.DateTimeFormat("en-LK", { dateStyle: "medium", timeZone: "UTC" });

export function vatDate(date: string) {
  return formatter.format(new Date(`${date}T00:00:00Z`));
}

export const vatInputLabels: Record<VatInputStatus, string> = {
  CLAIMABLE: "Claimable",
  NOT_CLAIMABLE: "Not claimable",
  APPORTION: "Apportioned",
  APPORTION_PENDING: "Apportionment needs verification",
  MISSING_CUSTOMS: "Customs declaration date missing",
  CLAIMED_ELSEWHERE: "Claimed in another period",
  UNALLOCATED: "Earlier purchase awaiting allocation",
  EXPIRED: "Credit deadline passed",
};
