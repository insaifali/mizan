import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { ProfileEditor } from "@/components/tax-profiles/profile-editor";
import { Button } from "@/components/ui/button";
import { BLANK_TAX_PROFILE_ID, TAX_PROFILES_PATH, toTaxProfileDraft } from "@/lib/tax-profiles";
import { getTaxProfile } from "@/server/tax-profile-queries";

export const metadata: Metadata = { title: "New tax profile" };

export default async function NewTaxProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string | string[] }>;
}) {
  const { from } = await searchParams;
  const id = typeof from === "string" ? from : BLANK_TAX_PROFILE_ID;
  const template = await getTaxProfile(id);
  if (!template?.isPreset) notFound();
  const blank = id === BLANK_TAX_PROFILE_ID;
  const draft = toTaxProfileDraft({
    ...template,
    name: blank ? "" : `${template.name} (copy)`,
    countryCode: blank ? "" : template.countryCode,
    sourceNote: blank ? null : template.sourceNote,
    validFrom: blank ? new Date().toISOString().slice(0, 10) : template.validFrom,
  });

  return (
    <div className="space-y-3 pt-5 sm:px-1 lg:px-2">
      <header>
        <Button asChild variant="ghost" className="-ml-3">
          <Link href={TAX_PROFILES_PATH}>
            <ChevronLeft /> Tax profiles
          </Link>
        </Button>
        <h1 className="text-4xl leading-tight font-medium tracking-tight">
          {blank ? "Create tax profile" : "Duplicate preset"}
        </h1>
        {!blank && (
          <p className="mt-1 text-sm text-muted-foreground">
            Copying the rules from {template.name}.
          </p>
        )}
      </header>
      <ProfileEditor key={id} initial={draft} />
    </div>
  );
}
