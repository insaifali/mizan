import "server-only";
import { verifiedRetentionDays } from "@/lib/business/retention";

export function configuredRetentionDays() {
  return verifiedRetentionDays({
    status: process.env.BUSINESS_RETENTION_STATUS,
    days: process.env.BUSINESS_RETENTION_DAYS,
  });
}
