import { redirect } from "next/navigation";

export default async function TaxCentre({ params }: PageProps<"/b/[orgSlug]/tax">) {
  const { orgSlug } = await params;
  redirect(`/b/${orgSlug}/tax/vat`);
}
