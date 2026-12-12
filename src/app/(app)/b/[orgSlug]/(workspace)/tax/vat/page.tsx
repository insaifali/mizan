import Link from "next/link";
import { listVatPeriods, vatToday } from "@/server/business/vat";
import { vatDate } from "@/lib/business/vat-display";

export default async function VatPeriods({
  params,
  searchParams,
}: PageProps<"/b/[orgSlug]/tax/vat">) {
  const { orgSlug } = await params;
  const requested = (await searchParams).year;
  const year =
    typeof requested === "string" &&
    /^\d{4}$/.test(requested) &&
    Number(requested) >= 1900 &&
    Number(requested) <= 9998
      ? Number(requested)
      : Number(vatToday().slice(0, 4));
  const { periods, workspace } = await listVatPeriods(orgSlug, year);
  const base = `/b/${orgSlug}/tax/vat`;
  return (
    <section className="panel space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-medium">VAT periods</h2>
          <p className="text-sm text-muted-foreground">
            {workspace.vatFrequency === "MONTHLY"
              ? "Monthly"
              : workspace.vatFrequency === "QUARTERLY"
                ? "Quarterly"
                : "VAT"}{" "}
            schedules use your posted sales and purchases.
          </p>
        </div>
        <nav aria-label="VAT period year" className="flex items-center gap-4">
          {year > 1900 && (
            <Link className="underline" href={`${base}?year=${year - 1}`}>
              {" "}
              {year - 1}
            </Link>
          )}
          <span className="font-semibold">{year}</span>
          {year < 9998 && (
            <Link className="underline" href={`${base}?year=${year + 1}`}>
              {" "}
              {year + 1}
            </Link>
          )}
        </nav>
      </div>
      {periods.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No VAT periods for {year}. If your business is registered for VAT, check its registration
          and filing frequency in{" "}
          <Link className="underline" href={`/b/${orgSlug}/settings`}>
            Settings
          </Link>
          .
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {periods.map(({ start, end, status }) => (
            <li key={start}>
              <Link
                href={`${base}/${start}`}
                className="flex flex-wrap justify-between gap-2 rounded-md py-3 hover:underline"
              >
                <span>
                  {vatDate(start)} – {vatDate(end)}
                </span>
                <span className="text-sm text-muted-foreground capitalize">
                  {status.toLowerCase()}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
