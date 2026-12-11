import type { Metadata } from "next";
import { requireMembership } from "@/server/auth";

export const metadata: Metadata = { title: "Business dashboard" };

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
      <section className="panel p-5">
        <h2 className="text-lg font-medium">Your workspace is ready</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Business records and tax tools will appear here as they become available.
        </p>
      </section>
    </div>
  );
}
