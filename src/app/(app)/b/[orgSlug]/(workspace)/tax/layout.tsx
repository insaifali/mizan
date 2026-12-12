import Link from "next/link";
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
      <nav aria-label="Business taxes" className="flex gap-2">
        <Link
          href={`/b/${orgSlug}/tax/vat`}
          className="rounded-full bg-primary px-5 py-2 text-primary-foreground"
        >
          VAT
        </Link>
      </nav>
      {children}
    </div>
  );
}
