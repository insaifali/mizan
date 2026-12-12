import Link from "next/link";
import { periodHref, periodLabels } from "@/lib/business/period-workflow";
import type { getPeriodRecord } from "@/server/business/period-data";

export function PeriodLink({
  slug,
  period,
}: {
  slug: string;
  period: Awaited<ReturnType<typeof getPeriodRecord>>;
}) {
  const status = period.existing?.status ?? "OPEN";
  return (
    <div className="panel flex flex-wrap items-center justify-between gap-x-3 px-5 py-2">
      <div>
        <p className="font-medium">Period status · {periodLabels[status]}</p>
        {status === "IN_REVIEW" && period.saved?.current && (
          <p role="status" className="text-sm text-muted-foreground">
            Figures changed since review.
          </p>
        )}
      </div>
      <Link
        className="inline-flex min-h-11 items-center text-sm underline"
        href={periodHref(slug, period.tax, period.start)}
      >
        Open period workflow
      </Link>
    </div>
  );
}
