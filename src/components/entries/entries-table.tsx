"use client";

import { useRef, useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { dateAtUtcMidnight, type EntryRow } from "@/lib/entries";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { deleteEntry } from "@/server/transactions";
import { useEntrySheet } from "./entry-sheet-provider";

export function EntriesTable({
  entries,
  currency,
  locale,
}: {
  entries: EntryRow[];
  currency: string;
  locale: string;
}) {
  const openEntry = useEntrySheet();
  const [selected, setSelected] = useState<EntryRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const trigger = useRef<HTMLElement | null>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const tableSection = useRef<HTMLDivElement>(null);
  const formatDate = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" });

  async function confirmDelete() {
    if (!selected || busy) return;
    setError("");
    setBusy(true);
    try {
      const result = await deleteEntry(selected.id);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      toast.success("Entry deleted.");
      trigger.current = null;
      setSelected(null);
    } catch {
      setError("Could not delete this entry. Refresh Entries to check whether it was deleted.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div ref={tableSection} tabIndex={-1} className="outline-none">
      <table className="block w-full text-sm sm:table">
        <thead className="hidden text-left text-xs text-muted-foreground sm:table-header-group">
          <tr className="border-b">
            <th scope="col" className="py-3 pl-4 font-medium">
              Date
            </th>
            <th scope="col" className="px-2 py-3 font-medium">
              Category
            </th>
            <th scope="col" className="px-2 py-3 font-medium">
              Type
            </th>
            <th scope="col" className="hidden px-2 py-3 font-medium lg:table-cell">
              Note
            </th>
            <th scope="col" className="px-2 py-3 text-right font-medium">
              Amount
            </th>
            <th scope="col" className="py-3 pr-4 text-right font-medium">
              Actions
            </th>
          </tr>
        </thead>
        <tbody className="block sm:table-row-group">
          {entries.map((entry) => {
            const date = formatDate.format(dateAtUtcMidnight(entry.date));
            const income = entry.type === "INCOME";
            return (
              <tr
                key={entry.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 gap-y-1 border-b p-3 last:border-b-0 hover:bg-panel-raised sm:table-row sm:p-0"
              >
                <td className="col-start-1 row-start-2 text-xs text-muted-foreground sm:py-3 sm:pl-4 sm:text-sm">
                  {date}
                </td>
                <td className="col-start-1 row-start-1 font-medium wrap-anywhere sm:px-2">
                  {entry.category}
                  {entry.note && (
                    <span
                      className="mt-1 hidden max-w-44 truncate text-xs font-normal text-muted-foreground sm:block lg:hidden"
                      title={entry.note}
                    >
                      {entry.note}
                    </span>
                  )}
                </td>
                <td className="col-start-1 row-start-3 text-xs text-muted-foreground sm:px-2">
                  {income ? (entry.taxable ? "Taxable income" : "Non-taxable income") : "Expense"}
                </td>
                <td className="col-span-2 row-start-4 text-xs break-words text-muted-foreground sm:hidden lg:table-cell lg:max-w-60 lg:px-2 lg:break-normal">
                  {entry.note ? (
                    <span className="line-clamp-2 wrap-anywhere" title={entry.note}>
                      {entry.note}
                    </span>
                  ) : (
                    <span className="hidden lg:inline">—</span>
                  )}
                </td>
                <td
                  className={cn(
                    "col-start-2 row-start-1 text-right font-medium whitespace-nowrap tabular-nums sm:px-2",
                    !income && "text-danger",
                  )}
                >
                  {income ? "+" : "−"}
                  {formatMoney(entry.amount, currency, locale)}
                </td>
                <td className="col-start-2 row-span-2 row-start-2 text-right sm:pr-3">
                  <div className="flex justify-end">
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`Edit ${entry.category} entry from ${date}`}
                      title="Edit entry"
                      onClick={() => openEntry(entry)}
                    >
                      <Pencil />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="text-danger"
                      aria-label={`Delete ${entry.category} entry from ${date}`}
                      title="Delete entry"
                      onClick={(event) => {
                        trigger.current = event.currentTarget;
                        setError("");
                        setSelected(entry);
                      }}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <Dialog
        open={selected !== null}
        onOpenChange={(open) => {
          if (!open && !busy) setSelected(null);
        }}
      >
        <DialogContent
          showCloseButton={false}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            cancel.current?.focus();
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            (trigger.current?.isConnected ? trigger.current : tableSection.current)?.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>Delete entry?</DialogTitle>
            <DialogDescription>
              This permanently removes the {selected?.category} entry
              {selected ? ` for ${formatMoney(selected.amount, currency, locale)}` : ""}.
            </DialogDescription>
          </DialogHeader>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              ref={cancel}
              variant="outline"
              disabled={busy}
              onClick={() => setSelected(null)}
            >
              Cancel
            </Button>
            <Button type="button" variant="destructive" disabled={busy} onClick={confirmDelete}>
              {busy ? "Deleting…" : "Delete entry"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
