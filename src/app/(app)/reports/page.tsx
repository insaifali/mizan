import type { Metadata } from "next";
import Link from "next/link";
import { FileText, Table } from "lucide-react";
import { CsvExportForm } from "@/components/reports/report-actions";
import { Button } from "@/components/ui/button";
import { TAX_PROFILES_PATH } from "@/lib/tax-profiles";
import { getTaxContext } from "@/server/tax-queries";

export const metadata: Metadata = { title: "Reports" };

export default async function ReportsPage() {
  const context = await getTaxContext();
  const today = new Date().toISOString().slice(0, 10);
  return (
    <div className="space-y-3 pt-5 sm:px-1 lg:px-2">
      <header className="pb-2">
        <h1 className="text-4xl leading-tight font-medium tracking-tight">Reports</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Download your entries or print a tax-year summary.
        </p>
      </header>
      <div className="grid items-start gap-3 lg:grid-cols-2">
        <section className="panel p-4 sm:p-5" aria-labelledby="csv-title">
          <h2 id="csv-title" className="flex items-center gap-2 text-lg font-medium">
            <Table size={18} strokeWidth={1.75} className="text-gold" /> Entries CSV
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Exports income and expenses for the dates you choose. Both dates are included.
          </p>
          <CsvExportForm from={context?.period.start ?? `${today.slice(0, 4)}-01-01`} to={today} />
        </section>
        <section className="panel p-4 sm:p-5" aria-labelledby="tax-summary-title">
          <h2 id="tax-summary-title" className="flex items-center gap-2 text-lg font-medium">
            <FileText size={18} strokeWidth={1.75} className="text-gold" /> Yearly tax summary
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {context
              ? `Income by category, an estimated tax breakdown, and tax paid using ${context.profile.name}.`
              : "Select a tax profile to prepare a yearly summary."}
          </p>
          <Button asChild variant="outline" className="mt-4 rounded-full">
            <Link href={context ? "/reports/tax-summary" : TAX_PROFILES_PATH}>
              {context ? "Open tax summary" : "Choose a tax profile"}
            </Link>
          </Button>
        </section>
      </div>
    </div>
  );
}
