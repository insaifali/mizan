import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, FileText, HandCoins, Scale } from "lucide-react";
import { formatMoney } from "@/lib/money";
import { loadVatThreshold } from "@/server/business/vat";
import { requireMembership } from "@/server/auth";

export const metadata: Metadata = { title: "Business dashboard" };

const cards = [
  {
    title: "Upcoming obligations",
    Icon: CalendarDays,
    path: "calendar",
    description:
      "Payment and return deadlines will appear when the compliance calendar is available.",
  },
  {
    title: "Withholding and CIT",
    Icon: HandCoins,
    path: "payments",
    description:
      "Track withholding payments and review corporate tax instalments as tools become available.",
  },
  {
    title: "Recent activity",
    Icon: FileText,
    path: "audit",
    description: "Open Audit to see recent workspace and member changes.",
  },
];

export default async function BusinessDashboard({ params }: PageProps<"/b/[orgSlug]/dashboard">) {
  const { orgSlug } = await params;
  const { organisation } = await requireMembership(orgSlug);
  const threshold = await loadVatThreshold(orgSlug);
  return (
    <div className="space-y-4 pt-5 sm:px-2">
      <header>
        <p className="text-sm text-muted-foreground">Business dashboard</p>
        <h1 className="mt-1 text-4xl font-medium tracking-tight wrap-anywhere">
          {organisation.legalName}
        </h1>
      </header>
      <div className="grid gap-3 lg:grid-cols-2">
        <section className="panel space-y-3 p-5">
          <Scale className="text-gold" size={18} strokeWidth={1.75} aria-hidden="true" />
          <h2 className="text-lg font-medium">VAT registration thresholds</h2>
          {threshold ? (
            <>
              <p className="text-sm text-muted-foreground">
                Taxable sales from posted invoices, before VAT.
              </p>
              <dl className="space-y-2 text-sm">
                {[
                  {
                    label: "Last 12 months",
                    window: threshold.annual,
                    limit: threshold.rule.params.thresholdAnnual,
                  },
                  {
                    label: "Current VAT period",
                    window: threshold.period,
                    limit: threshold.rule.params.thresholdPerPeriod,
                  },
                ].map(
                  ({ label, window, limit }) =>
                    window && (
                      <div key={label}>
                        <dt className="font-medium">
                          {label} ·{" "}
                          {
                            { OK: "OK", WARN_80: "80% reached", EXCEEDED: "Threshold reached" }[
                              window.status
                            ]
                          }
                        </dt>
                        <dd className="text-muted-foreground">
                          {formatMoney(window.total, threshold.currency)} of{" "}
                          {formatMoney(limit, threshold.currency)}
                        </dd>
                      </div>
                    ),
                )}
              </dl>
              {/^https:\/\//i.test(threshold.rule.sourceUrl) && (
                <a
                  className="block text-sm underline"
                  href={threshold.rule.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  Registration rule v{threshold.rule.version}
                </a>
              )}
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              Registration thresholds need verification.
            </p>
          )}
          <Link
            className="inline-flex min-h-11 items-center text-sm underline underline-offset-4"
            href={`/b/${orgSlug}/tax/vat`}
          >
            Open VAT schedules
          </Link>
        </section>
        {cards.map(({ title, Icon, path, description }) => (
          <section key={path} className="panel flex flex-col items-start gap-2 p-5">
            <Icon className="text-gold" size={18} strokeWidth={1.75} aria-hidden="true" />
            <h2 className="text-lg font-medium">{title}</h2>
            <p className="text-sm text-muted-foreground">{description}</p>
            <Link
              href={`/b/${organisation.slug}/${path}`}
              className="mt-auto inline-flex min-h-11 items-center text-sm underline underline-offset-4"
            >
              {path === "audit" ? "View audit activity" : `Open ${path}`}
            </Link>
          </section>
        ))}
      </div>
    </div>
  );
}
