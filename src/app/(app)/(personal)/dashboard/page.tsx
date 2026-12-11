import type { Metadata } from "next";
import { Dashboard } from "@/components/dashboard/dashboard";
import { getDashboard } from "@/server/dashboard";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string | string[] }>;
}) {
  const { month } = await searchParams;
  const dashboard = await getDashboard(typeof month === "string" ? month : undefined);
  return <Dashboard data={dashboard} />;
}
