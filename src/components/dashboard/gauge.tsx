import Link from "next/link";
import { HandCoins } from "lucide-react";
import type { DashboardZakat } from "@/lib/dashboard";
import { HAWL_DAYS, ZAKAT_RATE } from "@/lib/engines/zakat";
import { d, formatMoney, formatRate } from "@/lib/money";

const arc = "M 20 122 A 110 110 0 0 1 240 122";

export function NisabGauge({
  data,
  currency,
  locale,
}: {
  data: DashboardZakat;
  currency: string;
  locale: string;
}) {
  const money = (value: string) => formatMoney(value, currency, locale);
  if (data.mode !== "annual") {
    return (
      <section className="panel flex min-w-0 flex-col justify-between gap-4 p-5">
        <div>
          <h2 className="text-lg font-medium">Zakat</h2>
          <HandCoins size={24} strokeWidth={1.75} className="mt-4 text-gold" aria-hidden="true" />
          {data.mode === "receipt" ? (
            <>
              <p className="mt-2 text-2xl font-semibold">{money(data.total)}</p>
              <p className="text-sm text-muted-foreground">On-receipt estimate</p>
            </>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">
              {data.mode === "paused"
                ? "Zakat tracking is paused."
                : "Add the required metal quotes or complete your asset details to see the nisab estimate."}
            </p>
          )}
        </div>
        <Link
          href="/zakat"
          className="inline-flex min-h-11 items-center text-sm underline underline-offset-4"
        >
          View Zakat
        </Link>
      </section>
    );
  }
  const progress = Math.min(100, d(data.percent).toNumber());
  const stats = [
    ["Hawl", data.elapsed === null ? "—" : `Day ${Math.min(data.elapsed, HAWL_DAYS)}`],
    ["Est. outstanding", money(data.due)],
    ["Rate", formatRate(ZAKAT_RATE)],
  ];
  const status =
    data.status === "DUE"
      ? "Hawl complete"
      : data.status === "BELOW_NISAB"
        ? "Below nisab"
        : data.status === "RESET"
          ? "Hawl reset"
          : "Hawl in progress";
  return (
    <section
      className="panel flex min-w-0 flex-col justify-between p-5"
      aria-labelledby="nisab-heading"
    >
      <header className="flex flex-wrap items-start justify-between gap-2">
        <h2 id="nisab-heading" className="text-lg font-medium">
          Zakat vs nisab
        </h2>
        <span className="rounded-full border bg-panel-raised px-2.5 py-1 text-xs">{status}</span>
      </header>
      <div className="mx-auto mt-4 w-full max-w-64 text-center">
        <svg aria-hidden="true" viewBox="0 0 260 136" className="w-full overflow-visible">
          <path
            d={arc}
            fill="none"
            className="stroke-panel-raised"
            strokeWidth="17"
            strokeLinecap="round"
          />
          {progress > 0 && (
            <path
              d={arc}
              fill="none"
              className="stroke-gold"
              strokeWidth="17"
              strokeLinecap="round"
              pathLength="100"
              strokeDasharray={`${progress} 100`}
            />
          )}
          {Array.from({ length: 11 }, (_, index) => (
            <line
              key={index}
              x1="37"
              y1="122"
              x2={index % 5 === 0 ? "46" : "43"}
              y2="122"
              transform={`rotate(${index * 18} 130 122)`}
              className="stroke-muted-foreground/55"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          ))}
          <g transform={`rotate(${progress * 1.8} 130 122)`}>
            <path
              d="M 130 122 L 56 122"
              className="stroke-foreground"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <circle cx="130" cy="122" r="7" className="fill-foreground" />
          </g>
        </svg>
        <p className="text-[2.5rem] leading-none font-semibold tracking-tight">
          {d(data.percent).toDecimalPlaces(2).toString()}%
        </p>
        <p className="mt-1 text-xs text-muted-foreground">of {data.standard} nisab</p>
      </div>
      <dl className="mt-4 grid grid-cols-[1fr_1.5fr_auto] gap-2 border-t pt-3">
        {stats.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="mt-1 text-sm font-semibold wrap-anywhere">{value}</dd>
          </div>
        ))}
      </dl>
      <Link
        href="/zakat"
        className="mt-2 inline-flex min-h-11 items-center text-sm underline underline-offset-4"
      >
        View Zakat
      </Link>
    </section>
  );
}
