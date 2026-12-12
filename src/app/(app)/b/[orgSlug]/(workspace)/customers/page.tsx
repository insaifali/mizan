import type { Metadata } from "next";
import { PartyPage } from "@/components/business/party-page";

export const metadata: Metadata = { title: "Customers" };

export default async function Page({ params, searchParams }: PageProps<"/b/[orgSlug]/customers">) {
  const [{ orgSlug }, { q }] = await Promise.all([params, searchParams]);
  return <PartyPage slug={orgSlug} kind="customers" query={q} />;
}
