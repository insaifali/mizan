"use client";

import { useRef, useState, type FormEvent } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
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
import { AmountInput } from "@/components/ui/amount-input";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { dateAtUtcMidnight } from "@/lib/entries";
import { formatMoney } from "@/lib/money";
import type { TaxPaymentRow, TaxPeriod } from "@/lib/tax-page";
import { taxPaymentSchema } from "@/lib/validation";
import { deleteTaxPayment, saveTaxPayment } from "@/server/tax-payments";

type PaymentDialog = { mode: "add" } | { mode: "edit" | "delete"; payment: TaxPaymentRow };

export function TaxPayments({
  payments,
  taxPaid,
  currency,
  locale,
  period,
}: {
  payments: TaxPaymentRow[];
  taxPaid: string;
  currency: string;
  locale: string;
  period: TaxPeriod;
}) {
  const [dialog, setDialog] = useState<PaymentDialog | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const trigger = useRef<HTMLElement | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" });
  const money = (value: string) => formatMoney(value, currency, locale);
  const activePayment = dialog && "payment" in dialog ? dialog.payment : undefined;
  const defaultDate = period.end < period.today ? period.end : period.today;
  const futureYear = period.start > period.today;
  const isDeleting = dialog?.mode === "delete";

  function open(next: PaymentDialog, element: HTMLElement) {
    trigger.current = element;
    setError("");
    setDialog(next);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dialog || busy) return;
    const form = new FormData(event.currentTarget);
    const values = taxPaymentSchema.safeParse({
      date: form.get("date"),
      amount: form.get("amount"),
      note: form.get("note"),
    });
    setError("");
    if (!isDeleting && !values.success) {
      setError(values.error.issues[0].message);
      return;
    }
    setBusy(true);
    try {
      const result = isDeleting
        ? await deleteTaxPayment(activePayment?.id)
        : await saveTaxPayment(values.data, activePayment?.id);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      if (isDeleting) trigger.current = null;
      const moved =
        values.success && (values.data.date < period.start || values.data.date > period.end);
      toast.success(
        isDeleting
          ? "Tax payment deleted."
          : moved
            ? "Tax payment saved in a different tax year."
            : "Tax payment saved.",
      );
      setDialog(null);
    } catch {
      setError("Could not update the payment. Reload the page to check its current state.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel min-w-0 overflow-hidden" aria-labelledby="tax-payments">
      <header className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
        <div>
          <h2 id="tax-payments" tabIndex={-1} ref={heading} className="text-lg font-medium">
            Tax payments
          </h2>
          <p className="text-sm text-muted-foreground">
            Paid to date <span className="font-medium text-foreground">{money(taxPaid)}</span>
          </p>
        </div>
        <Button
          className="rounded-full"
          disabled={futureYear}
          onClick={(event) => open({ mode: "add" }, event.currentTarget)}
        >
          <Plus /> Add payment
        </Button>
      </header>
      {payments.length ? (
        <table className="block w-full text-sm sm:table">
          <thead className="hidden text-left text-xs text-muted-foreground sm:table-header-group">
            <tr className="border-y">
              <th scope="col" className="py-3 pl-5 font-medium">
                Date
              </th>
              <th scope="col" className="px-2 py-3 font-medium">
                Note
              </th>
              <th scope="col" className="px-2 py-3 text-right font-medium">
                Amount
              </th>
              <th scope="col" className="py-3 pr-5 text-right font-medium">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="block sm:table-row-group">
            {payments.map((payment) => {
              const date = dateFormat.format(dateAtUtcMidnight(payment.date));
              return (
                <tr
                  key={payment.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 border-t px-4 py-2 hover:bg-panel-raised sm:table-row sm:px-0 sm:py-0"
                >
                  <td className="col-start-1 row-start-1 text-sm sm:py-3 sm:pl-5">
                    {date}
                    {payment.date > period.today && (
                      <span className="block text-xs text-muted-foreground">Future-dated</span>
                    )}
                  </td>
                  <td className="col-start-1 row-start-2 min-w-0 text-sm wrap-anywhere text-muted-foreground sm:max-w-sm sm:px-2">
                    {payment.note || "—"}
                  </td>
                  <td className="col-start-2 row-start-1 text-right font-medium tabular-nums sm:px-2">
                    {money(payment.amount)}
                  </td>
                  <td className="col-start-2 row-start-2 sm:pr-4">
                    <div className="flex justify-end">
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={`Edit payment from ${date}`}
                        title="Edit payment"
                        onClick={(event) => open({ mode: "edit", payment }, event.currentTarget)}
                      >
                        <Pencil />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="text-danger"
                        aria-label={`Delete payment from ${date}`}
                        title="Delete payment"
                        onClick={(event) => open({ mode: "delete", payment }, event.currentTarget)}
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
      ) : (
        <p className="border-t px-5 py-5 text-sm text-muted-foreground">
          {futureYear
            ? "This tax year has not started."
            : "No payments recorded for this tax year."}
        </p>
      )}

      <Dialog
        open={!!dialog}
        onOpenChange={(next) => {
          if (!next && !busy) setDialog(null);
        }}
      >
        <DialogContent
          showCloseButton={false}
          onOpenAutoFocus={(event) => {
            if (isDeleting) {
              event.preventDefault();
              cancel.current?.focus();
            }
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            (trigger.current?.isConnected ? trigger.current : heading.current)?.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>
              {isDeleting
                ? "Delete tax payment?"
                : dialog?.mode === "edit"
                  ? "Edit tax payment"
                  : "Add tax payment"}
            </DialogTitle>
            <DialogDescription>
              {isDeleting && activePayment
                ? `This removes the recorded payment of ${money(activePayment.amount)}.`
                : "Record tax already paid or deducted. Payments are listed by payment date."}
            </DialogDescription>
          </DialogHeader>
          <form noValidate onSubmit={submit} className="grid gap-4">
            {!isDeleting && (
              <fieldset disabled={busy} className="grid min-w-0 gap-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="grid min-w-0 gap-2">
                    <Label htmlFor="payment-date">Payment date</Label>
                    <Input
                      id="payment-date"
                      name="date"
                      type="date"
                      max={period.today}
                      defaultValue={activePayment?.date ?? defaultDate}
                      required
                    />
                  </div>
                  <div className="grid min-w-0 gap-2">
                    <Label htmlFor="payment-amount">Amount ({currency})</Label>
                    <AmountInput
                      id="payment-amount"
                      name="amount"
                      defaultValue={activePayment?.amount ?? ""}
                      required
                    />
                  </div>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="payment-note">
                    Note <span className="font-normal text-muted-foreground">(optional)</span>
                  </Label>
                  <Input id="payment-note" name="note" defaultValue={activePayment?.note ?? ""} />
                </div>
              </fieldset>
            )}
            {error && (
              <p role="alert" className="text-sm text-danger">
                {error}
              </p>
            )}
            <DialogFooter>
              <Button
                type="button"
                ref={cancel}
                variant="outline"
                disabled={busy}
                onClick={() => setDialog(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant={isDeleting ? "destructive" : "default"}
                disabled={busy}
              >
                {busy
                  ? isDeleting
                    ? "Deleting…"
                    : "Saving…"
                  : isDeleting
                    ? "Delete payment"
                    : "Save payment"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
