import type { Metadata } from "next";
import Link from "next/link";
import { OrganisationSettingsForm, RevealIdentifiers } from "@/components/business/forms";
import { InviteEmailForm } from "@/components/business/invite-email-form";
import { Button } from "@/components/ui/button";
import { smtpSettings } from "@/lib/business/smtp";
import { sectors, vatFrequencies } from "@/lib/business/workspaces";
import { prisma } from "@/lib/db";
import { requireMembership } from "@/server/auth";
import { decryptIdentifier, maskIdentifier } from "@/server/business/encryption";

export const metadata: Metadata = { title: "Business settings" };

export default async function BusinessSettings({ params }: PageProps<"/b/[orgSlug]/settings">) {
  const { orgSlug } = await params;
  const { organisationId, role } = await requireMembership(orgSlug);
  const canReveal = role === "OWNER" || role === "ACCOUNTANT";
  const row = await prisma.organisation.findUniqueOrThrow({
    where: { id: organisationId },
    select: {
      legalName: true,
      citSectorCode: true,
      vatRegistered: true,
      vatFrequency: true,
      ssclRegistered: true,
      tin: canReveal,
      vatNumber: canReveal,
    },
  });

  function mask(field: "tin" | "vatNumber") {
    const value = row[field];
    if (!value) return null;
    try {
      return maskIdentifier(decryptIdentifier(value, organisationId, field));
    } catch {
      return "••••";
    }
  }
  const email =
    role === "OWNER"
      ? await prisma.organisation.findUnique({
          where: { id: organisationId },
          select: { smtpSettings: true },
        })
      : null;
  const smtp = smtpSettings.safeParse(email?.smtpSettings);
  const tin = canReveal ? mask("tin") : null;
  const vatNumber = canReveal ? mask("vatNumber") : null;
  const summary = [
    ["Legal business name", row.legalName],
    ["Business sector", sectors[row.citSectorCode as keyof typeof sectors] ?? "Unspecified"],
    [
      "VAT registration",
      row.vatRegistered
        ? row.vatFrequency
          ? vatFrequencies[row.vatFrequency]
          : "Registered"
        : "Unregistered",
    ],
    ["SSCL registration", row.ssclRegistered ? "Registered" : "Unregistered"],
    ...(canReveal
      ? [
          ["TIN", tin ?? "None"],
          ["VAT number", vatNumber ?? "None"],
        ]
      : []),
  ];
  return (
    <div className="space-y-4 pt-5 sm:px-2">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-4xl font-medium tracking-tight">Settings</h1>
        <Button asChild variant="outline">
          <Link href={`/b/${orgSlug}/settings/members`}>Members</Link>
        </Button>
      </header>
      {role === "OWNER" ? (
        <OrganisationSettingsForm slug={orgSlug} settings={{ ...row, tin, vatNumber }} />
      ) : (
        <section className="panel max-w-3xl p-5">
          <h2 className="text-xl font-medium">Organisation profile</h2>
          <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
            {summary.map(([label, value]) => (
              <div key={label}>
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="wrap-anywhere">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {role === "OWNER" && (
        <InviteEmailForm slug={orgSlug} settings={smtp.success ? smtp.data : null} />
      )}
      {role === "OWNER" && (
        <section className="panel max-w-3xl space-y-3 p-5">
          <h2 className="text-xl font-medium">Data &amp; privacy</h2>
          <Button asChild variant="outline">
            <Link href={`/b/${orgSlug}/settings/privacy`}>Manage organisation data</Link>
          </Button>
        </section>
      )}
      {canReveal && (tin || vatNumber) && <RevealIdentifiers slug={orgSlug} />}
    </div>
  );
}
