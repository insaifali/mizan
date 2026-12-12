import Link from "next/link";
import { notFound } from "next/navigation";
import { WorkspaceSwitcher } from "@/components/workspaces/workspace-switcher";
import { PrivacyForm } from "@/components/business/privacy-form";
import { Button } from "@/components/ui/button";
import { archiveAt, purgeEligibleAt } from "@/lib/business/retention";
import { prisma } from "@/lib/db";
import { getWorkspaceMemberships, requireMembership, requireUser } from "@/server/auth";
import { configuredRetentionDays } from "@/server/business/retention";

const formatDate = new Intl.DateTimeFormat("en-LK", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Colombo",
});

export default async function BusinessPrivacyPage({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}) {
  const { orgSlug } = await params;
  const { organisationId } = await requireMembership(orgSlug, ["OWNER"], { allowArchived: true });
  const [user, memberships, org] = await Promise.all([
    requireUser(),
    getWorkspaceMemberships(),
    prisma.organisation.findUnique({
      where: { id: organisationId },
      select: {
        legalName: true,
        deletionRequestedAt: true,
        purgeStartedAt: true,
        retentionHold: true,
      },
    }),
  ]);
  if (!org) notFound();
  const archiveDate = org.deletionRequestedAt && archiveAt(org.deletionRequestedAt);
  const archived = Boolean(archiveDate && archiveDate <= new Date());
  const days = configuredRetentionDays();
  const eligible =
    org.deletionRequestedAt && days !== null
      ? purgeEligibleAt(org.deletionRequestedAt, days)
      : null;
  return (
    <main className="app-frame mx-auto min-h-dvh max-w-4xl space-y-4 p-5 sm:my-4">
      <nav aria-label="Workspace navigation" className="flex flex-wrap items-center gap-3">
        <Link
          className="inline-flex min-h-11 items-center underline"
          href={archived ? "/" : `/b/${orgSlug}/settings`}
        >
          {archived ? "Back to Mizan" : "Back to Settings"}
        </Link>
        <div className="@container w-56">
          <WorkspaceSwitcher
            hasPersonal={user.hasPersonal}
            memberships={memberships}
            activeSlug={orgSlug}
          />
        </div>
      </nav>
      <h1 className="text-3xl font-medium">Data &amp; privacy</h1>
      <p>{org.legalName}</p>
      <section className="panel space-y-3 p-5">
        <h2 className="text-xl font-medium">Export organisation data</h2>
        <p>Download a ZIP with CSVs and original attachments. It contains private business data.</p>
        {org.purgeStartedAt ? (
          <p>Permanent deletion is in progress.</p>
        ) : (
          <Button asChild>
            <a href={`/b/${orgSlug}/settings/privacy/export`}>Download organisation ZIP</a>
          </Button>
        )}
      </section>
      <section className="panel space-y-3 p-5">
        <h2 className="text-xl font-medium">Delete organisation</h2>
        <p>
          Requesting deletion starts a seven-day grace period. After that, the workspace is
          archived. Permanent deletion is subject to retention and any active hold.
        </p>
        {archiveDate && (
          <p role="status">
            {archived ? "Archived since" : "Grace period ends"} {formatDate.format(archiveDate)}{" "}
            (Sri Lanka time).
          </p>
        )}
        {org.retentionHold ? (
          <p>A retention hold is active.</p>
        ) : days === null ? (
          <p>Retention period needs verification. Permanent deletion is on hold.</p>
        ) : eligible ? (
          <p>Earliest permanent deletion {formatDate.format(eligible)} (Sri Lanka time).</p>
        ) : null}
        {!archived && !org.purgeStartedAt && (
          <PrivacyForm
            key={org.deletionRequestedAt ? "pending" : "active"}
            slug={orgSlug}
            name={org.legalName}
            pendingDeletion={Boolean(org.deletionRequestedAt)}
          />
        )}
      </section>
      <nav className="flex flex-wrap gap-4" aria-label="Legal information">
        <Link className="underline" href="/privacy">
          Privacy notice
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
      </nav>
    </main>
  );
}
