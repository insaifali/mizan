import { TaxTabs } from "@/components/business/tax-tabs";
import { requireMembership } from "@/server/auth";

export default async function TaxCentreLayout({
  children,
  params,
}: LayoutProps<"/b/[orgSlug]/tax">) {
  const { orgSlug } = await params;
  await requireMembership(orgSlug);
  return (
    <div className="space-y-4 pt-5 sm:px-2">
      <h1 className="text-4xl font-medium tracking-tight">Tax centre</h1>
      <TaxTabs slug={orgSlug} />
      {children}
    </div>
  );
}
