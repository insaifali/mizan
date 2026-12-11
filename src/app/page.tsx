import { Check, Circle } from "lucide-react";
import Link from "next/link";
import { ThemeToggle } from "@/components/theme-toggle";
import { calculateAnnualTax } from "@/lib/engines/tax";
import { formatMoney } from "@/lib/money";

// Temporary starter page. Claude replaces it with the real landing page in Phase 4.
const checks = [
  { label: "Next.js, React, TypeScript", done: true },
  { label: "Tailwind CSS design tokens (dark + light)", done: true },
  { label: "Tax & zakat engines with tests", done: true },
  { label: "Database connected (Neon)", done: false },
  { label: "Sign-in (Clerk)", done: false },
];

export default function StarterPage() {
  const sample = calculateAnnualTax("4300000", {
    personalRelief: "1800000",
    brackets: [
      { width: "1000000", rate: "0.06" },
      { width: "500000", rate: "0.18" },
      { width: "500000", rate: "0.24" },
      { width: "500000", rate: "0.30" },
      { width: null, rate: "0.36" },
    ],
  });

  return (
    <main className="min-h-dvh p-0 sm:p-3">
      <div className="app-frame grid min-h-dvh place-items-center p-4 sm:min-h-[calc(100dvh-1.5rem)] sm:p-8">
        <section className="panel w-full max-w-xl p-6 sm:p-8">
          <header className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="bg-gold text-gold-foreground grid size-12 place-items-center rounded-2xl text-lg font-semibold">
                M
              </div>
              <div>
                <p className="text-lg leading-tight font-medium">Mizan</p>
                <p className="text-muted-foreground text-sm">Tax &amp; zakat desk</p>
              </div>
            </div>
            <ThemeToggle />
          </header>

          <p className="text-muted-foreground mt-8 text-sm">Starter project · v0.1</p>
          <h1 className="mt-1 text-3xl font-medium tracking-tight sm:text-4xl">Setup is running</h1>
          <p className="text-muted-foreground mt-2">
            Follow README.md, then paste the kickoff prompt from docs/PROMPTS.md into Claude.
          </p>

          <ul className="mt-6 divide-y">
            {checks.map((c) => (
              <li key={c.label} className="flex items-center gap-3 py-3 text-sm">
                {c.done ? (
                  <span className="bg-primary text-primary-foreground grid size-6 place-items-center rounded-full">
                    <Check className="size-3.5" strokeWidth={2.5} />
                  </span>
                ) : (
                  <Circle className="text-muted-foreground size-6" strokeWidth={1.5} />
                )}
                <span className={c.done ? "" : "text-muted-foreground"}>{c.label}</span>
              </li>
            ))}
          </ul>

          <div className="bg-panel-raised mt-6 rounded-2xl border p-4">
            <p className="text-muted-foreground text-xs">Engine check · Sri Lanka 2026/27 · income LKR 4,300,000</p>
            <p className="mt-1 text-2xl font-semibold">{formatMoney(sample.totalTax, "LKR")}</p>
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/sign-in" className="bg-primary text-primary-foreground inline-flex min-h-11 items-center rounded-lg px-4 font-medium">
              Sign in
            </Link>
            <Link href="/sign-up" className="bg-panel-raised inline-flex min-h-11 items-center rounded-lg border px-4 font-medium">
              Create account
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}
