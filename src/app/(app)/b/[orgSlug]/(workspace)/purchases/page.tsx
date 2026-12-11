import type { Metadata } from "next";
import { SpendingPage } from "@/components/business/spending-page";

export const metadata: Metadata = { title: "Purchases" };

export default async function Page({ params, searchParams }: PageProps<"/b/[orgSlug]/purchases">) {
  const [{ orgSlug }, query] = await Promise.all([params, searchParams]);
  return <SpendingPage slug={orgSlug} kind="purchases" query={query} />;
}
