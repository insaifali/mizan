import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Scale } from "lucide-react";
import { TaxEstimate } from "@/components/tax/tax-estimate";
import { TaxPayments } from "@/components/tax/tax-payments";
import { ProfileSource, ProfileStatus } from "@/components/tax-profiles/profile-summary";
import { Button } from "@/components/ui/button";
import { dateAtUtcMidnight } from "@/lib/entries";
import { TAX_PROFILES_PATH } from "@/lib/tax-profiles";
import { getTaxSnapshot } from "@/server/tax-queries";

export const metadata: Metadata = { title: "Tax" };

export default async function TaxPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string | string[] }>;
}) {
  const { year } = await searchParams;
  const requested =
    typeof year === "string" && /^[1-9][0-9]{3}$/.test(year) && year !== "9999"
      ? Number(year)
      : undefined;
  const snapshot = await getTaxSnapshot(requested);

  if (!snapshot) {
    return (
      <div className="space-y-3 pt-5 sm:px-1 lg:px-2">
        <h1 className="text-4xl leading-tight font-medium tracking-tight">Tax</h1>
        <section
          className="panel grid justify-items-start gap-3 p-5"
          aria-labelledby="choose-tax-profile"
        >
          <Scale className="text-gold" size={24} strokeWidth={1.75} aria-hidden="true" />
          <h2 id="choose-tax-profile" className="text-xl font-medium">
            Choose an active tax profile
          </h2>
          <p className="text-sm text-muted-foreground">
            A profile provides the tax-year dates, personal relief, and rates used for your
            estimates.
          </p>
          <Button asChild>
            <Link href={TAX_PROFILES_PATH}>Open tax profiles</Link>
          </Button>
        </section>
      </div>
    );
  }

  const {
    profile,
    period,
    accountCurrency,
    locale,
    payments,
    incomeToDate,
    projectedIncome,
    taxPaid,
  } = snapshot;
  const formatter = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" });
  const date = (value: string) => formatter.format(dateAtUtcMidnight(value));
  const country = new Intl.DisplayNames([locale], { type: "region" }).of(profile.countryCode);
  const outsideValidity =
    profile.validFrom > period.start ||
    (profile.validTo !== null && profile.validTo !== undefined && profile.validTo < period.end);

  return (
    <div className="space-y-3 pt-5 sm:px-1 lg:px-2">
      <header className="flex flex-wrap items-end justify-between gap-3 pb-2">
        <div>
          <p className="text-xs text-muted-foreground">
            YA {period.label} · {country ?? profile.countryCode} · {profile.currency}
          </p>
          <h1 className="mt-1 text-4xl leading-tight font-medium tracking-tight">Income tax</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Your estimated tax to date, full-year projection, and payments.
          </p>
        </div>
        <Button asChild variant="outline" className="rounded-full">
          <Link href={TAX_PROFILES_PATH}>
            <Scale /> Tax profiles
          </Link>
        </Button>
      </header>

      <section
        className="panel flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5"
        aria-label="Tax year"
      >
        <div>
          <h2 className="text-lg font-medium">Tax year {period.label}</h2>
          <p className="text-sm text-muted-foreground">
            {date(period.start)} – {date(period.end)}
          </p>
        </div>
        <nav className="flex flex-wrap items-center gap-2" aria-label="Switch tax year">
          <Button
            asChild={period.year > 1000}
            variant="outline"
            size="icon"
            disabled={period.year <= 1000}
            aria-label="Previous tax year"
          >
            {period.year > 1000 ? (
              <Link href={`/tax?year=${period.year - 1}`}>
                <ChevronLeft />
              </Link>
            ) : (
              <ChevronLeft />
            )}
          </Button>
          {period.year !== period.currentYear && (
            <Button asChild variant="outline">
              <Link href="/tax">Current tax year</Link>
            </Button>
          )}
          <Button
            asChild={period.year < 9998}
            variant="outline"
            size="icon"
            disabled={period.year >= 9998}
            aria-label="Next tax year"
          >
            {period.year < 9998 ? (
              <Link href={`/tax?year=${period.year + 1}`}>
                <ChevronRight />
              </Link>
            ) : (
              <ChevronRight />
            )}
          </Button>
        </nav>
      </section>
      {outsideValidity && (
        <p className="panel px-4 py-3 text-sm text-muted-foreground">
          {profile.name} does not cover this entire tax year. The estimates below use its rules.
          Choose a profile that matches the period in Settings.
        </p>
      )}

      <TaxEstimate
        key={`${profile.id}:${period.year}`}
        profile={profile}
        period={period}
        accountCurrency={accountCurrency}
        locale={locale}
        incomeToDate={incomeToDate}
        projectedIncome={projectedIncome}
        taxPaid={taxPaid}
      />
      <TaxPayments
        key={period.year}
        payments={payments}
        taxPaid={taxPaid}
        currency={accountCurrency}
        locale={locale}
        period={period}
      />
      <section className="panel p-4 sm:p-5" aria-labelledby="active-tax-profile">
        <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-xs text-muted-foreground">Active tax profile</p>
            <h2 id="active-tax-profile" className="text-lg font-medium wrap-anywhere">
              {profile.name}
            </h2>
          </div>
          <ProfileStatus status={profile.status} active />
        </div>
        <ProfileSource sourceUrl={profile.sourceUrl} sourceNote={profile.sourceNote} />
        <p className="mt-2 border-t pt-3 text-sm text-muted-foreground">
          Estimates are for planning and cover progressive tax on general income. Confirm final
          figures with the tax authority or a qualified accountant.
        </p>
      </section>
    </div>
  );
}
