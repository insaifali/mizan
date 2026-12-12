import Link from "next/link";
import { CalendarDays, Check, ChevronLeft, ChevronRight } from "lucide-react";
import { prisma } from "@/lib/db";
import { addMonths, monthEnd } from "@/lib/engines/business/dates";
import { periodHref } from "@/lib/business/period-workflow";
import { cn } from "@/lib/utils";
import { requireMembership } from "@/server/auth";
import { calendarLabels, calendarWriteRoles, loadCalendarMonth } from "@/server/business/calendar";
import { markCalendarPaid } from "@/server/business/calendar-actions";
import { vatToday } from "@/server/business/vat";

const dateFormat = new Intl.DateTimeFormat("en-LK", { dateStyle: "medium", timeZone: "UTC" });
const monthFormat = new Intl.DateTimeFormat("en-LK", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const statusLabels = {
  DONE: "Complete",
  OVERDUE: "Overdue",
  DUE_SOON: "Due soon",
  UPCOMING: "Upcoming",
};

const tabGroupClass =
  "inline-flex flex-wrap gap-1 rounded-2xl border border-border bg-panel-raised p-1";
const tabClass = "inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-medium";
const inactiveTabClass = "text-muted-foreground hover:bg-panel hover:text-foreground";

export default async function CalendarPage({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<{ month?: string; view?: string }>;
}) {
  const { orgSlug } = await params;
  const { organisationId, role } = await requireMembership(orgSlug);
  const query = await searchParams;
  const today = vatToday();
  const month =
    typeof query.month === "string" && /^20\d{2}-(0[1-9]|1[0-2])$/.test(query.month)
      ? query.month
      : today.slice(0, 7);
  const view = query.view === "month" ? "month" : "list";
  const firstDay = new Date(month + "-01");
  const offset = (firstDay.getUTCDay() + 6) % 7;
  const days = Number(monthEnd(firstDay).slice(-2));
  const org = await prisma.organisation.findUniqueOrThrow({ where: { id: organisationId } });
  const { items, notices } = await loadCalendarMonth(org, month, today);
  const base = `/b/${orgSlug}`;
  const href = (target: string, mode = view) =>
    `${base}/calendar?month=${target.slice(0, 7)}&view=${mode}`;
  const canMarkPaid = calendarWriteRoles.some((allowed) => allowed === role);

  return (
    <div className="space-y-4 pt-5 sm:px-2">
      <h1 className="text-3xl font-semibold">Calendar</h1>
      <div className="flex flex-wrap gap-2">
        <nav aria-label="Change calendar month" className={tabGroupClass}>
          <Link
            className={cn(tabClass, inactiveTabClass)}
            href={href(addMonths(month + "-01", -1))}
          >
            <ChevronLeft size={16} aria-hidden="true" />
            Previous month
          </Link>
          <Link
            className={cn(tabClass, inactiveTabClass)}
            aria-current={month === today.slice(0, 7) ? "date" : undefined}
            href={href(today)}
          >
            <CalendarDays size={16} aria-hidden="true" />
            This month
          </Link>
          <Link className={cn(tabClass, inactiveTabClass)} href={href(addMonths(month + "-01", 1))}>
            Next month
            <ChevronRight size={16} aria-hidden="true" />
          </Link>
        </nav>
        <nav aria-label="Calendar view" className={tabGroupClass}>
          {(["list", "month"] as const).map((mode) => (
            <Link
              key={mode}
              className={cn(
                tabClass,
                view === mode
                  ? "bg-primary font-semibold text-primary-foreground"
                  : inactiveTabClass,
              )}
              aria-current={view === mode ? "page" : undefined}
              href={href(month, mode)}
            >
              {view === mode && <Check size={16} aria-hidden="true" />}
              {mode === "list" ? "List view" : "Month view"}
            </Link>
          ))}
        </nav>
      </div>
      <section className="panel space-y-4 p-4 sm:p-6" aria-labelledby="calendar-month">
        <h2 id="calendar-month" className="text-xl font-semibold">
          {monthFormat.format(firstDay)}
        </h2>
        {view === "month" && (
          <div className="grid grid-cols-7 gap-1 text-center text-xs sm:text-sm">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
              <span key={day}>{day}</span>
            ))}
            {Array.from({ length: offset }, (_, index) => (
              <span key={`blank-${index}`} />
            ))}
            {Array.from({ length: days }, (_, index) => {
              const date = month + "-" + String(index + 1).padStart(2, "0");
              return (
                <div key={date} className="rounded-lg border border-[var(--border)] px-0.5 py-2">
                  <time dateTime={date} aria-current={date === today ? "date" : undefined}>
                    {index + 1}
                  </time>
                  {items
                    .filter((item) => item.dueDate === date)
                    .map((item) => (
                      <a
                        key={item.key}
                        className="block break-words underline"
                        href={`#${item.id}`}
                      >
                        {calendarLabels[item.kind]}
                      </a>
                    ))}
                </div>
              );
            })}
          </div>
        )}
        {notices.length > 0 && <p>Dates need verification for {notices.join(", ")}.</p>}
        {items.length === 0 && <p>No verified deadlines for this month.</p>}
        {items.length > 0 && (
          <p>Mark paid updates the calendar. Record payment amounts in the relevant tax area.</p>
        )}
        <ul className="divide-y divide-[var(--border)]">
          {items.map((item) => (
            <li
              key={item.key}
              id={item.id}
              className="flex scroll-mt-28 flex-wrap items-center justify-between gap-3 py-3"
            >
              <div>
                <h3 className="font-medium">{calendarLabels[item.kind]}</h3>
                <p>
                  <time dateTime={item.dueDate}>{dateFormat.format(new Date(item.dueDate))}</time> ·{" "}
                  {statusLabels[item.status]}
                </p>
              </div>
              {item.status !== "DONE" &&
                (item.kind === "VAT_RETURN" ? (
                  <Link className="underline" href={periodHref(orgSlug, "VAT", item.periodStart)}>
                    Open filing workflow
                  </Link>
                ) : item.kind === "WHT_REMITTANCE" ? (
                  <Link className="underline" href={`${base}/payments`}>
                    Open Payments &amp; WHT
                  </Link>
                ) : (
                  canMarkPaid && (
                    <form action={markCalendarPaid.bind(null, orgSlug, month, item.key)}>
                      <button
                        className="rounded-full border border-[var(--border)] px-4 py-2"
                        type="submit"
                      >
                        Mark paid
                      </button>
                    </form>
                  )
                ))}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
