import Link from "next/link";
import { ArrowRight, HandCoins, List, Scale } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";

const features = [
  { title: "Daily entries", description: "Keep income and expenses in one place.", icon: List },
  {
    title: "Income tax",
    description: "Estimate what to set aside using your chosen tax profile.",
    icon: Scale,
  },
  {
    title: "Zakat",
    description: "Track your wealth against nisab and follow your hawl.",
    icon: HandCoins,
  },
];

export default function HomePage() {
  return (
    <main className="p-0 sm:p-3">
      <div className="app-frame mx-auto flex min-h-dvh max-w-[1500px] flex-col rounded-none px-4 py-3 sm:min-h-[calc(100dvh-1.5rem)] sm:rounded-frame sm:px-8 lg:px-12">
        <header className="panel flex items-center justify-between gap-2 px-3 py-2 sm:px-4">
          <div className="flex items-center gap-2.5">
            <span className="grid size-11 place-items-center rounded-lg bg-gold text-gold-foreground">
              <Scale size={20} strokeWidth={1.75} />
            </span>
            <span className="text-lg font-medium">Mizan</span>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Link
              href="/sign-in"
              className="flex min-h-11 items-center rounded-full border bg-panel-raised px-4 text-sm font-medium hover:bg-accent"
            >
              Sign in
            </Link>
          </div>
        </header>

        <section className="mx-auto grid w-full max-w-6xl flex-1 content-center gap-10 py-12 lg:grid-cols-[1.15fr_0.85fr] lg:items-center lg:gap-16">
          <div>
            <h1 className="max-w-xl text-5xl leading-[1.03] font-medium tracking-tight sm:text-6xl lg:text-7xl">
              Your personal tax and zakat desk
            </h1>
            <p className="mt-5 max-w-md text-base text-muted-foreground sm:text-lg">
              Record daily income and expenses, plan for tax, and see where you stand on zakat.
            </p>
            <Link
              href="/sign-up"
              className="mt-7 inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-5 font-medium text-primary-foreground hover:opacity-90"
            >
              Create account <ArrowRight size={18} strokeWidth={1.75} />
            </Link>
          </div>

          <ul className="panel divide-y px-5 sm:px-6">
            {features.map(({ title, description, icon: Icon }) => (
              <li key={title} className="flex items-start gap-4 py-5">
                <span className="grid size-11 shrink-0 place-items-center rounded-lg border bg-panel-raised text-gold">
                  <Icon size={18} strokeWidth={1.75} />
                </span>
                <div>
                  <h2 className="text-lg font-medium">{title}</h2>
                  <p className="text-sm text-muted-foreground">{description}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
        <footer className="flex flex-wrap gap-4 px-2 pb-3 text-sm text-muted-foreground">
          <Link className="underline" href="/privacy">
            Privacy
          </Link>
          <Link className="underline" href="/terms">
            Terms
          </Link>
          <Link className="underline" href="/dpa">
            DPA template
          </Link>
          <Link className="underline" href="/sub-processors">
            Sub-processors
          </Link>
        </footer>
      </div>
    </main>
  );
}
