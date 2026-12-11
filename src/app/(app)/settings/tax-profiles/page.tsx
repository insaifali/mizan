import type { Metadata } from "next";
import Link from "next/link";
import { Copy, Pencil, Plus } from "lucide-react";
import { ProfileActions } from "@/components/tax-profiles/profile-actions";
import { ProfileSource, ProfileStatus } from "@/components/tax-profiles/profile-summary";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/money";
import {
  BLANK_TAX_PROFILE_ID,
  TAX_PROFILES_PATH,
  formatTaxYearStart,
  type TaxProfileRecord,
} from "@/lib/tax-profiles";
import { listTaxProfiles } from "@/server/tax-profile-queries";
import { getCurrentUser } from "@/server/user";

export const metadata: Metadata = { title: "Tax profiles" };

function ProfileCard({ profile, active }: { profile: TaxProfileRecord; active: boolean }) {
  const template = profile.id === BLANK_TAX_PROFILE_ID;
  return (
    <article className="panel flex min-w-0 flex-col gap-3 p-4 sm:p-5">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-lg font-medium wrap-anywhere">{profile.name}</h3>
          {!template && (
            <p className="text-xs text-muted-foreground">
              {profile.countryCode} · {profile.currency}
            </p>
          )}
        </div>
        <ProfileStatus status={profile.status} active={active} template={template} />
      </header>
      {!template && (
        <dl className="grid grid-cols-2 gap-2 border-y py-3 text-sm">
          <div>
            <dt className="text-xs text-muted-foreground">Personal relief</dt>
            <dd>{formatMoney(profile.personalRelief, profile.currency)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Tax-year start</dt>
            <dd>{formatTaxYearStart(profile.yearStartMonth, profile.yearStartDay)}</dd>
          </div>
        </dl>
      )}
      <ProfileSource sourceUrl={profile.sourceUrl} sourceNote={profile.sourceNote} />
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
        {profile.isPreset ? (
          template ? (
            <Button asChild variant="outline">
              <Link href={`${TAX_PROFILES_PATH}/new`}>
                <Plus /> Start from blank
              </Link>
            </Button>
          ) : (
            <>
              <Button asChild variant="ghost">
                <Link href={`${TAX_PROFILES_PATH}/${profile.id}`}>View rules</Link>
              </Button>
              <Button asChild variant="outline">
                <Link
                  href={`${TAX_PROFILES_PATH}/new?from=${profile.id}`}
                  aria-label={`Duplicate ${profile.name}`}
                >
                  <Copy /> Duplicate
                </Link>
              </Button>
            </>
          )
        ) : (
          <Button asChild variant="outline">
            <Link href={`${TAX_PROFILES_PATH}/${profile.id}`} aria-label={`Edit ${profile.name}`}>
              <Pencil /> Edit
            </Link>
          </Button>
        )}
        <ProfileActions
          id={profile.id}
          name={profile.name}
          active={active}
          canDelete={!profile.isPreset}
          canActivate={!template}
        />
      </div>
    </article>
  );
}

export default async function TaxProfilesPage() {
  const [user, profiles] = await Promise.all([getCurrentUser(), listTaxProfiles()]);
  const own = profiles.filter((profile) => !profile.isPreset);
  const presets = profiles.filter((profile) => profile.isPreset);
  const active = profiles.find((profile) => profile.id === user.taxProfileId);

  return (
    <div className="space-y-4 pt-5 sm:px-1 lg:px-2">
      <header className="flex flex-wrap items-end justify-between gap-3 pb-2">
        <div>
          <p className="text-xs text-muted-foreground">Settings</p>
          <h1 className="text-4xl leading-tight font-medium tracking-tight">Tax profiles</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {active
              ? `Active profile: ${active.name}`
              : "Choose a profile to use for tax estimates."}
          </p>
        </div>
        <Button asChild className="rounded-full">
          <Link href={`${TAX_PROFILES_PATH}/new`}>
            <Plus /> Create new
          </Link>
        </Button>
      </header>
      <section aria-labelledby="own-profiles">
        <h2 id="own-profiles" className="mb-2 text-lg font-medium">
          Your profiles
        </h2>
        {own.length ? (
          <div className="grid gap-3 lg:grid-cols-2">
            {own.map((profile) => (
              <ProfileCard key={profile.id} profile={profile} active={profile.id === active?.id} />
            ))}
          </div>
        ) : (
          <p className="panel px-5 py-4 text-sm text-muted-foreground">
            Create a profile from scratch or duplicate a built-in preset to customize its rules.
          </p>
        )}
      </section>
      <section aria-labelledby="presets">
        <h2 id="presets" className="mb-2 text-lg font-medium">
          Built-in presets
        </h2>
        <div className="grid gap-3 lg:grid-cols-2">
          {presets.map((profile) => (
            <ProfileCard key={profile.id} profile={profile} active={profile.id === active?.id} />
          ))}
        </div>
      </section>
    </div>
  );
}
