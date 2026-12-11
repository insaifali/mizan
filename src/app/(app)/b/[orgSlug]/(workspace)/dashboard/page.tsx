import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, FileText, HandCoins, Scale } from "lucide-react";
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
    title: "VAT and SSCL",
    Icon: Scale,
    path: "tax",
    description: "Review your VAT position, SSCL turnover and registration thresholds here.",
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
  return (
    <div className="space-y-4 pt-5 sm:px-2">
      <header>
        <p className="text-sm text-muted-foreground">Business dashboard</p>
        <h1 className="mt-1 text-4xl font-medium tracking-tight wrap-anywhere">
          {organisation.legalName}
        </h1>
      </header>
      <div className="grid gap-3 lg:grid-cols-2">
        {cards.map(({ title, Icon, path, description }) => (
          <section key={path} className="panel flex flex-col items-start gap-2 p-5">
            <Icon className="text-gold" size={18} strokeWidth={1.75} aria-hidden="true" />
            <h2 className="text-lg font-medium">{title}</h2>
            <p className="text-sm text-muted-foreground">{description}</p>
            <Link
              href={`/b/${organisation.slug}/${path}`}
              className="mt-auto inline-flex min-h-11 items-center text-sm underline underline-offset-4"
            >
              {path === "audit"
                ? "View audit activity"
                : `Open ${path === "tax" ? "tax centre" : path}`}
            </Link>
          </section>
        ))}
      </div>
    </div>
  );
}
