import { notFound } from "next/navigation";
import { requireMembership } from "@/server/auth";

const sections = {
  sales: "Sales",
  purchases: "Purchases",
  expenses: "Expenses",
  payments: "Payments & WHT",
  assets: "Assets",
  tax: "Tax centre",
  calendar: "Calendar",
  reports: "Reports",
};

export default async function BusinessSection({ params }: PageProps<"/b/[orgSlug]/[section]">) {
  const { orgSlug, section } = await params;
  await requireMembership(orgSlug);
  if (!Object.hasOwn(sections, section)) notFound();
  const title = sections[section as keyof typeof sections];
  return (
    <div className="space-y-4 pt-5 sm:px-2">
      <h1 className="text-4xl font-medium tracking-tight">{title}</h1>
      <p className="panel p-5 text-sm text-muted-foreground">
        This section will open when its tools are ready.
      </p>
    </div>
  );
}
