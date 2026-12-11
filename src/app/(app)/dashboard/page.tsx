import type { Metadata } from "next";
import { DashboardPreview } from "@/components/dashboard/dashboard-preview";
import { getCurrentUser } from "@/server/user";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string | string[] }>;
}) {
  const [user, { month }] = await Promise.all([getCurrentUser(), searchParams]);
  return (
    <DashboardPreview
      name={user.name?.split(/\s+/)[0]}
      month={typeof month === "string" ? month : undefined}
    />
  );
}
