import { formatMoney } from "@/lib/money";

const progress = 212;
const maximum = 300;
const arc = "M 20 122 A 110 110 0 0 1 240 122";
const stats = [
  ["Hawl", "Day 212"],
  ["Est. due now", formatMoney("0", "LKR")],
  ["Rate", "2.5%"],
];

export function NisabGauge() {
  return (
    <section
      className="panel flex min-w-0 flex-col justify-between p-5"
      aria-labelledby="nisab-heading"
    >
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="nisab-heading" className="text-lg font-medium">
            Zakat vs nisab
          </h2>
          <p className="text-xs text-muted-foreground">Sample wealth against the gold threshold</p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border bg-panel-raised px-2.5 py-1 text-xs">
          <span className="size-1.5 rounded-full bg-success" /> Hawl in progress
        </span>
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
          <path
            d={arc}
            fill="none"
            className="stroke-gold"
            strokeWidth="17"
            strokeLinecap="round"
            pathLength="100"
            strokeDasharray={`${(100 * progress) / maximum} 100`}
          />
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
          <g className="nisab-needle">
            <path
              d="M 130 122 L 56 122"
              className="stroke-foreground"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <circle cx="130" cy="122" r="7" className="fill-foreground" />
          </g>
        </svg>
        <p className="text-[2.5rem] leading-none font-semibold tracking-tight">{progress}%</p>
        <p className="mt-1 text-xs text-muted-foreground">of gold nisab</p>
      </div>
      <dl className="mt-4 grid grid-cols-3 gap-2 border-t pt-3">
        {stats.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="mt-1 text-sm font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
