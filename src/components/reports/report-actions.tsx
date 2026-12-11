"use client";

import { useState, type FormEvent } from "react";
import { Download, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { reportDatesSchema } from "@/lib/reports";

export function CsvExportForm({ from, to }: { from: string; to: string }) {
  const [error, setError] = useState("");
  function validate(event: FormEvent<HTMLFormElement>) {
    const form = new FormData(event.currentTarget);
    const result = reportDatesSchema.safeParse({ from: form.get("from"), to: form.get("to") });
    setError(result.success ? "" : result.error.issues[0].message);
    if (!result.success) event.preventDefault();
  }
  return (
    <form
      action="/reports/entries.csv"
      method="get"
      onSubmit={validate}
      className="mt-4 grid gap-3"
    >
      <div className="grid grid-cols-2 gap-3">
        <div className="grid min-w-0 gap-2">
          <Label htmlFor="report-from">From</Label>
          <Input id="report-from" name="from" type="date" defaultValue={from} required />
        </div>
        <div className="grid min-w-0 gap-2">
          <Label htmlFor="report-to">To</Label>
          <Input id="report-to" name="to" type="date" defaultValue={to} required />
        </div>
      </div>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <Button type="submit" className="justify-self-start rounded-full">
        <Download /> Download CSV
      </Button>
    </form>
  );
}

export function PrintReportButton() {
  return (
    <Button className="rounded-full" onClick={() => window.print()}>
      <Printer /> Print or save PDF
    </Button>
  );
}
