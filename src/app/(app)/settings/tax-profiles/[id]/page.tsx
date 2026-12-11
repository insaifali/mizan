import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, Copy } from "lucide-react";
import { ProfileEditor } from "@/components/tax-profiles/profile-editor";
import { ProfileStatus, ProfileSource } from "@/components/tax-profiles/profile-summary";
import { TaxPreview } from "@/components/tax-profiles/tax-preview";
import { Button } from "@/components/ui/button";
import { formatMoney, formatRate } from "@/lib/money";
import {
  BLANK_TAX_PROFILE_ID,
  TAX_PROFILES_PATH,
  formatTaxYearStart,
  toTaxProfileDraft,
  type TaxProfileRecord,
} from "@/lib/tax-profiles";
import { getTaxProfile } from "@/server/tax-profile-queries";

export const metadata: Metadata = { title: "Tax profile rules" };

function PresetRules({ profile }: { profile: TaxProfileRecord }) {
  return (
    <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,0.65fr)]">
      <section className="panel min-w-0 space-y-4 p-5">
        <ProfileStatus status={profile.status} />
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div>
            <dt className="text-xs text-muted-foreground">Personal relief</dt>
            <dd>{formatMoney(profile.personalRelief, profile.currency)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Tax-year start</dt>
            <dd>{formatTaxYearStart(profile.yearStartMonth, profile.yearStartDay)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Valid from</dt>
            <dd>{profile.validFrom}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Valid to</dt>
            <dd>{profile.validTo ?? "Open-ended"}</dd>
          </div>
        </dl>
        <table className="w-full text-sm">
          <caption className="mb-2 text-left text-lg font-medium">Tax brackets</caption>
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th scope="col" className="pb-2 font-medium">
                Band
              </th>
              <th scope="col" className="pb-2 font-medium">
                Width
              </th>
              <th scope="col" className="pb-2 text-right font-medium">
                Rate
              </th>
            </tr>
          </thead>
          <tbody>
            {profile.brackets.map((band, index) => (
              <tr key={index} className="border-b">
                <td className="py-2">{index + 1}</td>
                <td>
                  {band.width === null ? "Balance" : formatMoney(band.width, profile.currency)}
                </td>
                <td className="text-right">{formatRate(band.rate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <ProfileSource sourceUrl={profile.sourceUrl} sourceNote={profile.sourceNote} />
      </section>
      <TaxPreview draft={toTaxProfileDraft(profile)} />
    </div>
  );
}

export default async function TaxProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const profile = await getTaxProfile(id);
  if (!profile || id === BLANK_TAX_PROFILE_ID) notFound();

  return (
    <div className="space-y-3 pt-5 sm:px-1 lg:px-2">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <Button asChild variant="ghost" className="-ml-3">
            <Link href={TAX_PROFILES_PATH}>
              <ChevronLeft /> Tax profiles
            </Link>
          </Button>
          <h1 className="text-4xl leading-tight font-medium tracking-tight wrap-anywhere">
            {profile.isPreset ? profile.name : "Edit tax profile"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {profile.isPreset ? "Read-only preset" : profile.name}
          </p>
        </div>
        {profile.isPreset && (
          <Button asChild className="rounded-full">
            <Link href={`${TAX_PROFILES_PATH}/new?from=${id}`}>
              <Copy /> Duplicate preset
            </Link>
          </Button>
        )}
      </header>
      {profile.isPreset ? (
        <PresetRules profile={profile} />
      ) : (
        <ProfileEditor key={id} profileId={id} initial={toTaxProfileDraft(profile)} />
      )}
    </div>
  );
}
