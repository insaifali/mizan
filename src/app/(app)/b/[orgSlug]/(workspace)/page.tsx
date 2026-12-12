import { redirect } from "next/navigation";
import { businessDashboard } from "@/lib/business/workspaces";
import { requireMembership } from "@/server/auth";

export default async function BusinessHome({ params }: PageProps<"/b/[orgSlug]">) {
  const { orgSlug } = await params;
  const { organisation } = await requireMembership(orgSlug);
  redirect(businessDashboard(organisation.slug));
}
