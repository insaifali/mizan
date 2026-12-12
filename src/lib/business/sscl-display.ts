export const ssclDeadlineStatus = "Payment and return dates need verification";

export function ssclThresholdLabel(
  status: "OK" | "WARN_80" | "EXCEEDED" | null,
  hasImports: boolean,
) {
  if (hasImports) return "Importer threshold needs review";
  if (status === null) return "Threshold needs verification";
  return { OK: "Below threshold", WARN_80: "80% reached", EXCEEDED: "Threshold reached" }[status];
}
