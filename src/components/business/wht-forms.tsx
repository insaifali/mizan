"use client";

import { useActionState, useEffect, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { AmountInput } from "@/components/ui/amount-input";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { whtMoney, type WhtActionState } from "@/lib/business/wht";
import { formatMoney, formatRate } from "@/lib/money";
import {
  loadWhtCategories,
  previewWhtPayment,
  recordWhtRemittance,
  saveWhtPayment,
  saveWhtReceipt,
} from "@/server/business/wht-actions";

type Party = { id: string; name: string };
const selectClass =
  "min-h-11 w-full rounded-md border border-input bg-background px-3 text-sm shadow-xs focus-visible:ring-2 focus-visible:ring-ring";

function Feedback({ state }: { state: { error?: string; success?: string } }) {
  return (
    <>
      {state.error && (
        <p role="alert" className="text-sm text-danger">
          {state.error}
        </p>
      )}
      {state.success && (
        <p role="status" className="text-sm">
          {state.success}
        </p>
      )}
    </>
  );
}

function ContactOptions({ parties }: { parties: Party[] }) {
  return (
    <>
      <option value="">Choose a contact</option>
      {parties.map((party) => (
        <option key={party.id} value={party.id}>
          {party.name}
        </option>
      ))}
    </>
  );
}

export function OutgoingWhtForm({
  slug,
  today,
  defaultDate,
  parties,
  currency,
  initialId,
}: {
  slug: string;
  today: string;
  defaultDate: string;
  parties: Party[];
  currency: string;
  initialId: string;
}) {
  const id = useId();
  const [requestId, setRequestId] = useState(initialId);
  const [partyId, setPartyId] = useState("");
  const [date, setDate] = useState(defaultDate);
  const [category, setCategory] = useState("");
  const [gross, setGross] = useState("");
  const [rule, setRule] = useState<{
    date: string;
    value: Awaited<ReturnType<typeof loadWhtCategories>>;
  }>();
  const [preview, setPreview] = useState<{
    key: string;
    value: Awaited<ReturnType<typeof previewWhtPayment>>;
  }>();
  const key = JSON.stringify([partyId, date, category, gross]);
  const currentRule = rule?.date === date ? rule.value : undefined;
  const currentPreview = preview?.key === key ? preview.value : undefined;
  const quote = currentPreview && "wht" in currentPreview ? currentPreview : undefined;
  const [state, submit, pending] = useActionState<WhtActionState, FormData>(
    async (previous, form) => {
      const result = await saveWhtPayment(slug, previous, form);
      if (result.nextRequestId) {
        setGross("");
        setPreview(undefined);
        setRequestId(result.nextRequestId);
      }
      return result;
    },
    {},
  );

  useEffect(() => {
    if (!date) return;
    let active = true;
    loadWhtCategories(slug, date)
      .then((value) => {
        if (active) setRule({ date, value });
      })
      .catch(() => {
        if (active)
          setRule({ date, value: { error: "Could not load the withholding categories." } });
      });
    return () => {
      active = false;
    };
  }, [slug, date]);

  useEffect(() => {
    if (!partyId || !date || !category || !whtMoney.safeParse(gross).success) return;
    let active = true;
    const timer = setTimeout(() => {
      previewWhtPayment(slug, { partyId, date, category, gross })
        .then((value) => {
          if (active) setPreview({ key, value });
        })
        .catch(() => {
          if (active)
            setPreview({ key, value: { error: "Could not check the withholding estimate." } });
        });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [slug, partyId, date, category, gross, key]);

  return (
    <form action={submit} className="mt-4 space-y-4">
      <input type="hidden" name="requestId" value={requestId} />
      <input type="hidden" name="expectedWht" value={quote?.wht ?? ""} />
      <fieldset disabled={pending} className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor={`${id}-supplier`}>Supplier or payee</Label>
          <select
            id={`${id}-supplier`}
            required
            name="partyId"
            className={selectClass}
            value={partyId}
            onChange={(event) => setPartyId(event.target.value)}
          >
            <ContactOptions parties={parties} />
          </select>
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${id}-date`}>Payment date</Label>
          <Input
            id={`${id}-date`}
            required
            name="date"
            type="date"
            max={today}
            value={date}
            onChange={(event) => {
              setDate(event.target.value);
              setCategory("");
              setRule(undefined);
              setPreview(undefined);
            }}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${id}-category`}>WHT category</Label>
          <select
            id={`${id}-category`}
            required
            name="category"
            className={selectClass}
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          >
            <option value="">Choose the type of payment</option>
            {currentRule?.categories?.map(({ key, label, unavailable }) => (
              <option key={key} value={key} disabled={unavailable}>
                {label}
                {unavailable ? " · Needs verification" : ""}
              </option>
            ))}
            <option disabled>Resident individual service fees · Needs verification</option>
          </select>
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${id}-gross`}>Gross amount before withholding</Label>
          <AmountInput
            id={`${id}-gross`}
            required
            name="gross"
            value={gross}
            onValueChange={setGross}
            placeholder="0.00"
          />
        </div>
      </fieldset>
      {currentRule?.error && (
        <p role="status" className="text-sm text-muted-foreground">
          {currentRule.error}
        </p>
      )}
      {currentRule?.sourceUrl?.startsWith("https://") && (
        <a
          className="inline-block text-sm underline"
          href={currentRule.sourceUrl}
          target="_blank"
          rel="noreferrer"
        >
          Withholding rule v{currentRule.version}
        </a>
      )}
      <div aria-live="polite">
        {quote && quote.gross && quote.wht && quote.net && quote.rate && (
          <>
            <dl className="grid gap-2 rounded-lg border p-3 sm:grid-cols-3">
              {[
                ["Gross", quote.gross],
                [`Withhold ${formatRate(quote.rate)}`, quote.wht],
                ["Pay the supplier", quote.net],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-sm text-muted-foreground">{label}</dt>
                  <dd className="font-medium tabular-nums">{formatMoney(value, currency)}</dd>
                </div>
              ))}
            </dl>
            {quote.due && <p className="mt-2 text-sm">Remittance due {quote.due}</p>}
            {quote.priorMonthlyGross && quote.threshold && (
              <p className="text-sm">
                Earlier payments to this payee in this category this month{" "}
                {formatMoney(quote.priorMonthlyGross, currency)} · Threshold{" "}
                {formatMoney(quote.threshold, currency)}
              </p>
            )}
          </>
        )}
        {currentPreview?.error && <p className="text-sm text-danger">{currentPreview.error}</p>}
      </div>
      <Feedback state={state} />
      <Button disabled={pending || !quote?.wht} type="submit">
        Record supplier payment
      </Button>
    </form>
  );
}

export function IncomingWhtForm({
  slug,
  today,
  defaultDate,
  parties,
}: {
  slug: string;
  today: string;
  defaultDate: string;
  parties: Party[];
}) {
  const id = useId();
  const [state, submit, pending] = useActionState<WhtActionState, FormData>(
    saveWhtReceipt.bind(null, slug),
    {},
  );
  return (
    <form action={submit} className="mt-4 space-y-4">
      <fieldset disabled={pending} className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor={`${id}-payer`}>Who withheld the tax?</Label>
          <select name="partyId" id={`${id}-payer`} className={selectClass} required>
            <ContactOptions parties={parties} />
          </select>
        </div>
        {[
          ["date", "Receipt date", "date", defaultDate],
          ["certificate", "Certificate number", "text", ""],
          ["gross", "Gross amount on certificate", "text", ""],
          ["withheld", "Tax withheld on certificate", "text", ""],
        ].map(([name, label, type, value]) => {
          const Field = name === "gross" || name === "withheld" ? AmountInput : Input;
          return (
            <div className="grid gap-2" key={name}>
              <Label htmlFor={`${id}-${name}`}>{label}</Label>
              <Field
                required
                name={name}
                id={`${id}-${name}`}
                type={type}
                defaultValue={value}
                max={type === "date" ? today : undefined}
                maxLength={name === "certificate" ? 100 : undefined}
              />
            </div>
          );
        })}
      </fieldset>
      <Feedback state={state} />
      <Button disabled={pending} type="submit">
        Record received certificate
      </Button>
    </form>
  );
}

export function WhtRemittanceForm({
  slug,
  month,
  amount,
  today,
}: {
  slug: string;
  month: string;
  amount: string;
  today: string;
}) {
  const id = useId();
  const [state, submit, pending] = useActionState<WhtActionState, FormData>(
    recordWhtRemittance.bind(null, slug),
    {},
  );
  return (
    <form action={submit} className="space-y-3">
      <input type="hidden" name="month" value={month} />
      <input type="hidden" name="amount" value={amount} />
      <fieldset disabled={pending} className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor={`${id}-paid`}>Date paid to IRD</Label>
          <Input
            id={`${id}-paid`}
            required
            type="date"
            name="paidOn"
            max={today}
            defaultValue={today}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${id}-reference`}>IRD payment reference</Label>
          <Input id={`${id}-reference`} required name="reference" maxLength={100} />
        </div>
      </fieldset>
      <Feedback state={state} />
      <Button disabled={pending} type="submit">
        Record payment to IRD
      </Button>
    </form>
  );
}
