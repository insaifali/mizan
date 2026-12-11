import type { Metadata } from "next";
import { PartyPage } from "@/components/business/party-page";

export const metadata: Metadata = { title: "Suppliers" };

export default async function Page({ params, searchParams }: PageProps<"/b/[orgSlug]/suppliers">) {
  const [{ orgSlug }, { q }] = await Promise.all([params, searchParams]);
  return <PartyPage slug={orgSlug} kind="suppliers" query={q} />;
}
