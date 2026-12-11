"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { dateAtUtcMidnight } from "@/lib/entries";
import { d, formatMoney } from "@/lib/money";
import type { ZakatHistoryRow, ZakatSettings } from "@/lib/zakat-page";
import { recordZakatPayment, saveZakatSettings, syncHawl } from "@/server/zakat";

export function HawlSync({ transition }: { transition: string }) {
  const router = useRouter();
  const attempted = useRef("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (attempted.current === transition) return;
    attempted.current = transition;
    syncHawl()
      .then(() => router.refresh())
      .catch(() => setFailed(true));
  }, [router, transition]);

  return failed ? (
    <p role="alert" className="text-sm text-danger">
      Could not save the hawl update. Reload to try again.
    </p>
  ) : null;
}

const selectClass =
  "h-11 w-full min-w-0 rounded-lg border border-input bg-panel-raised px-3 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

export function ZakatPreferences({ settings, today }: { settings: ZakatSettings; today: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const start = form.get("start");
    setBusy(true);
    setError("");
    try {
      const result = await saveZakatSettings({
        nisabStandard: form.get("standard"),
        zakatMethod: form.get("method"),
        hawlRule: form.get("rule"),
        ...(start === (settings.hawlStartDate ?? "") ? {} : { hawlStartDate: start || null }),
      });
      if (result.ok) toast.success("Zakat settings saved.");
      else setError(result.message);
    } catch {
      setError("Could not save settings. Reload to check the current selection.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel p-4 sm:p-5" aria-labelledby="zakat-settings-title">
      <h2 id="zakat-settings-title" className="text-lg font-medium">
        Zakat settings
      </h2>
      <form onSubmit={save} className="mt-3">
        <fieldset disabled={busy} className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor="zakat-standard">Nisab standard</Label>
            <select
              id="zakat-standard"
              name="standard"
              className={selectClass}
              defaultValue={settings.nisabStandard}
            >
              <option value="GOLD">Gold</option>
              <option value="SILVER">Silver</option>
            </select>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="zakat-method">Method</Label>
            <select
              id="zakat-method"
              name="method"
              className={selectClass}
              defaultValue={settings.zakatMethod}
            >
              <option value="ANNUAL_WEALTH">Annual wealth</option>
              <option value="ON_RECEIPT">On receipt</option>
            </select>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="zakat-rule">Hawl rule</Label>
            <select
              id="zakat-rule"
              name="rule"
              className={selectClass}
              defaultValue={settings.hawlRule}
            >
              <option value="START_AND_END">Start and end</option>
              <option value="CONTINUOUS">Continuous</option>
            </select>
          </div>
          <div className="grid min-w-0 gap-2">
            <Label htmlFor="hawl-start">Hawl start date</Label>
            <Input
              id="hawl-start"
              type="date"
              name="start"
              max={today}
              defaultValue={settings.hawlStartDate ?? ""}
            />
          </div>
          <p className="text-xs text-muted-foreground sm:col-span-2">
            Set a known start date if you already began a hawl. Annual wealth is evaluated when you
            open this page using the balances and quotes available then.
          </p>
          {error && (
            <p role="alert" className="text-sm text-danger sm:col-span-2">
              {error}
            </p>
          )}
          <Button type="submit" disabled={busy} className="justify-self-start">
            {busy ? "Saving…" : "Save settings"}
          </Button>
        </fieldset>
      </form>
    </section>
  );
}

function PayZakat({
  record,
  remaining,
  currency,
  locale,
}: {
  record: ZakatHistoryRow;
  remaining: string;
  currency: string;
  locale: string;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const full = submitter instanceof HTMLButtonElement && submitter.value === "full";
    setError("");
    setBusy(true);
    try {
      const result = await recordZakatPayment({
        id: record.id,
        payment: full ? "full" : { amount: form.get("amount") },
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      toast.success("Zakat payment recorded.");
      setOpen(false);
    } catch {
      setError("Could not record the payment. Reload to check the balance.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!busy) {
          setError("");
          setOpen(next);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" className="whitespace-normal">
          Record payment
        </Button>
      </DialogTrigger>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Record zakat payment</DialogTitle>
          <DialogDescription>
            Balance remaining {formatMoney(remaining, currency, locale)}.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-3">
          <div className="grid gap-2">
            <Label htmlFor={`zakat-payment-${record.id}`}>Partial payment ({currency})</Label>
            <Input
              id={`zakat-payment-${record.id}`}
              name="amount"
              inputMode="decimal"
              disabled={busy}
            />
          </div>
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="ghost" disabled={busy} onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="outline" disabled={busy}>
              Save partial
            </Button>
            <Button type="submit" value="full" disabled={busy}>
              Mark fully paid
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ZakatHistory({
  records,
  currency,
  locale,
}: {
  records: ZakatHistoryRow[];
  currency: string;
  locale: string;
}) {
  const date = (value: string) =>
    new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).format(
      dateAtUtcMidnight(value),
    );
  const money = (value: string) => formatMoney(value, currency, locale);
  return (
    <section className="panel min-w-0 overflow-hidden" aria-labelledby="zakat-history">
      <h2 id="zakat-history" className="p-4 text-lg font-medium sm:p-5">
        Zakat payment history
      </h2>
      {records.length ? (
        <ul className="divide-y border-t">
          {records.map((record) => {
            const remaining = d(record.amountDue).minus(record.amountPaid);
            return (
              <li
                key={record.id}
                className="grid items-center gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:px-5"
              >
                <div>
                  <p className="text-sm font-medium">
                    {date(record.hawlStart)} – {date(record.hawlEnd)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {remaining.lte(0)
                      ? record.paidAt
                        ? `Paid in full on ${date(record.paidAt)}`
                        : "Paid in full"
                      : remaining.eq(record.amountDue)
                        ? "Unpaid"
                        : "Partially paid"}
                  </p>
                </div>
                <div className="text-sm tabular-nums">
                  <p>Due {money(record.amountDue)}</p>
                  <p className="text-muted-foreground">Paid {money(record.amountPaid)}</p>
                </div>
                {remaining.gt(0) && (
                  <div>
                    <PayZakat
                      record={record}
                      remaining={remaining.toFixed(2)}
                      currency={currency}
                      locale={locale}
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="border-t px-5 py-5 text-sm text-muted-foreground">
          No completed hawls recorded yet.
        </p>
      )}
    </section>
  );
}
