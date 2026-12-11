"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Scale,
  Wallet,
} from "lucide-react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AddEntryButton } from "@/components/entries/entry-buttons";
import { Button } from "@/components/ui/button";
import { NisabGauge } from "./gauge";
import { defaultMonth, months, sampleEntries } from "./sample-data";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { TAX_PROFILES_PATH } from "@/lib/tax-profiles";

export function DashboardPreview({ name, month }: { name?: string; month?: string }) {
  const router = useRouter();
  const monthIndex = months.findIndex((item) => item.month === (month ?? defaultMonth));
  const selectedIndex =
    monthIndex < 0 ? months.findIndex((item) => item.month === defaultMonth) : monthIndex;
  const selected = months[selectedIndex];
  const entries = sampleEntries.filter((entry) => entry.month === selected.month);
  const monthStrip = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const strip = monthStrip.current;
    const tile = strip?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (strip && tile) {
      strip.scrollLeft = tile.offsetLeft - (strip.clientWidth - tile.offsetWidth) / 2;
    }
  }, [selectedIndex]);

  function selectMonth(index: number) {
    router.replace(`/dashboard?month=${months[index].month}`, { scroll: false });
  }

  const stats = [
    {
      label: "Income",
      value: selected.income,
      color: "text-primary",
      icon: ArrowDownLeft,
      history: "0,21 10,18 20,20 30,13 40,14 50,7 60,5",
    },
    {
      label: "Expenses",
      value: selected.expenses,
      color: "text-danger",
      icon: ArrowUpRight,
      history: "0,19 10,15 20,18 30,10 40,13 50,7 60,9",
    },
    {
      label: "Tax estimate",
      value: "246960",
      icon: Scale,
      history: "0,22 10,20 20,18 30,14 40,12 50,10 60,6",
    },
    {
      label: "Tax set aside",
      value: "170000",
      icon: Wallet,
      history: "0,22 10,19 20,19 30,13 40,12 50,7 60,7",
    },
  ];

  return (
    <div className="space-y-3 pt-5 sm:px-1 lg:px-2">
      <header className="flex flex-wrap items-end justify-between gap-4 pb-2">
        <div>
          <p className="text-xs text-muted-foreground">YA 2026/27 · Sri Lanka · LKR</p>
          <h1 className="mt-1 text-4xl leading-tight font-medium tracking-tight">
            {name ? `Welcome, ${name}` : "Your dashboard"}
          </h1>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
            <CircleHelp size={15} strokeWidth={1.75} /> Sample data for your tax and zakat desk
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" className="rounded-full">
            <Link href={TAX_PROFILES_PATH}>
              <Scale /> Tax profiles
            </Link>
          </Button>
          <AddEntryButton />
        </div>
      </header>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(278px,0.52fr)]">
        <section
          className="panel flex min-w-0 flex-col overflow-hidden"
          aria-labelledby="cash-flow-heading"
        >
          <header className="flex flex-wrap items-start justify-between gap-2 px-5 pt-5">
            <div>
              <h2 id="cash-flow-heading" className="text-lg font-medium">
                Income vs expenses
              </h2>
              <p className="text-xs text-muted-foreground">Monthly activity for the tax year</p>
            </div>
            <div className="flex gap-3 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <span className="size-2 rounded-sm bg-primary" /> Income
              </span>
              <span className="flex items-center gap-1.5">
                <span className="size-2 rounded-sm bg-muted-foreground" /> Expenses
              </span>
            </div>
          </header>
          <div className="h-52 min-w-0 flex-1 basis-52 px-3 pt-2 sm:px-4">
            <ResponsiveContainer width="100%" height="100%" minHeight={190}>
              <BarChart data={months} margin={{ top: 12, bottom: 2, left: 1, right: 1 }} barGap={3}>
                <XAxis
                  dataKey="month"
                  tick={{ fill: "var(--muted-foreground)", fontSize: 10 }}
                  tickLine={false}
                  axisLine={{ stroke: "var(--border)" }}
                  interval={0}
                />
                <YAxis hide domain={[0, 600000]} />
                <Tooltip
                  cursor={{ fill: "var(--panel-raised)" }}
                  contentStyle={{
                    background: "var(--popover)",
                    border: "1px solid var(--border)",
                    borderRadius: "var(--radius)",
                    color: "var(--foreground)",
                    fontSize: 12,
                  }}
                  labelStyle={{ color: "var(--foreground)" }}
                  itemStyle={{ color: "var(--foreground)" }}
                  formatter={(value) => (value == null ? "" : formatMoney(String(value), "LKR"))}
                />
                <Bar
                  name="Income"
                  dataKey="income"
                  fill="var(--primary)"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={21}
                  isAnimationActive={false}
                />
                <Bar
                  name="Expenses"
                  dataKey="expenses"
                  fill="var(--muted-foreground)"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={21}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex items-center gap-1.5 border-t bg-panel-raised p-2 sm:gap-2">
            <Button
              variant="outline"
              size="icon"
              className="shrink-0"
              aria-label="Previous month"
              disabled={selectedIndex === 0}
              onClick={() => selectMonth(selectedIndex - 1)}
            >
              <ChevronLeft />
            </Button>
            <div
              ref={monthStrip}
              className="relative flex min-w-0 flex-1 [scrollbar-width:thin] gap-1 overflow-x-auto"
              aria-label="Tax year months"
            >
              {months.map((item, index) => (
                <button
                  key={item.month}
                  type="button"
                  aria-pressed={selectedIndex === index}
                  className={cn(
                    "inline-flex h-11 min-w-11 flex-1 items-center justify-center rounded-lg border px-1 text-xs transition-colors",
                    selectedIndex === index
                      ? "border-primary bg-primary/10 text-foreground"
                      : "text-muted-foreground hover:bg-panel-raised",
                  )}
                  onClick={() => selectMonth(index)}
                >
                  {item.month}
                </button>
              ))}
            </div>
            <div className="hidden shrink-0 px-1 text-right text-xs sm:block">
              <p>{selectedIndex + 1} of 12</p>
              <p className="text-muted-foreground">months</p>
            </div>
            <Button
              variant="outline"
              size="icon"
              className="shrink-0"
              aria-label="Next month"
              disabled={selectedIndex === months.length - 1}
              onClick={() => selectMonth(selectedIndex + 1)}
            >
              <ChevronRight />
            </Button>
          </div>
        </section>
        <NisabGauge />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="Summary">
        {stats.map(({ label, value, color, icon: Icon, history }, index) => (
          <section key={label} className="panel relative min-w-0 overflow-hidden p-4">
            <h2 className="flex items-center gap-2 text-sm text-muted-foreground">
              <Icon size={16} strokeWidth={1.75} className={color} />
              {label}
            </h2>
            <p className="mt-2 text-2xl leading-tight font-semibold tracking-tight">
              {value === null ? "—" : formatMoney(String(value), "LKR")}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {index < 2 ? selected.month : "Tax year to date"}
            </p>
            {value !== null && (
              <svg
                aria-hidden="true"
                viewBox="0 0 60 25"
                className="absolute right-3 bottom-2 w-12 text-muted-foreground/60"
              >
                <polyline
                  points={history}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
              </svg>
            )}
          </section>
        ))}
      </div>

      <section
        id="recent-entries"
        className="panel min-w-0 overflow-hidden"
        aria-labelledby="recent-entries-heading"
      >
        <header className="flex items-center justify-between px-5 py-4">
          <h2 id="recent-entries-heading" className="text-lg font-medium">
            Recent entries
          </h2>
          <span className="text-xs text-muted-foreground">{selected.month} · sample</span>
        </header>
        {entries.length ? (
          <table className="block w-full text-sm sm:table">
            <thead className="hidden text-left text-xs text-muted-foreground sm:table-header-group">
              <tr>
                <th scope="col" className="px-5 pb-2 font-normal">
                  Entry
                </th>
                <th scope="col" className="pb-2 font-normal">
                  Category
                </th>
                <th scope="col" className="pb-2 font-normal">
                  Date
                </th>
                <th scope="col" className="px-5 pb-2 text-right font-normal">
                  Amount
                </th>
              </tr>
            </thead>
            <tbody className="block sm:table-row-group">
              {entries.map((entry) => (
                <tr
                  key={entry.id}
                  id={`entry-${entry.id}`}
                  className="grid scroll-mt-4 grid-cols-[minmax(0,1fr)_auto] border-t px-4 py-2 target:bg-primary/10 hover:bg-panel-raised sm:table-row sm:px-0 sm:py-0"
                >
                  <td className="font-medium sm:h-12 sm:px-5">{entry.title}</td>
                  <td className="col-start-1 row-start-2 text-xs text-muted-foreground sm:text-sm">
                    {entry.category}
                  </td>
                  <td className="col-start-2 row-start-2 text-right text-xs text-muted-foreground sm:text-left sm:text-sm">
                    {entry.date}
                  </td>
                  <td
                    className={cn(
                      "col-start-2 row-start-1 text-right font-medium sm:px-5",
                      entry.type === "expense" && "text-danger",
                    )}
                  >
                    {entry.type === "expense" ? "−" : "+"}
                    {formatMoney(entry.amount, "LKR")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="border-t px-5 py-6 text-sm text-muted-foreground">
            No sample entries for {selected.month}.
          </p>
        )}
      </section>
    </div>
  );
}
