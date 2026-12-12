"use client";

import { useActionState, useId, useState } from "react";
import { adjustmentLabels, type CitActionState } from "@/lib/business/cit";
import { Button } from "@/components/ui/button";
import { AmountInput } from "@/components/ui/amount-input";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  recordCitInstalment,
  saveAuditedProfit,
  saveCitAdjustment,
  saveFixedAsset,
} from "@/server/business/cit-actions";

const selectClass =
  "min-h-11 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:ring-2 focus-visible:ring-ring";

function Feedback({ state }: { state: CitActionState }) {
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

export function AssetForm({
  slug,
  today,
  asset,
}: {
  slug: string;
  today: string;
  asset?: {
    id: string;
    name: string;
    assetClass: string;
    cost: string;
    dateInUse: string;
    disposedOn: string;
    disposalProceeds: string;
  };
}) {
  const id = useId();
  const empty = {
    name: "",
    assetClass: "",
    cost: "",
    dateInUse: today,
    disposedOn: "",
    disposalProceeds: "",
  };
  const [fields, setFields] = useState(asset ?? empty);
  const [state, submit, pending] = useActionState<CitActionState, FormData>(
    async (previous, form) => {
      const result = await saveFixedAsset(slug, previous, form);
      if (result.success && !asset) setFields(empty);
      return result;
    },
    {},
  );

  function update(name: keyof typeof empty, value: string) {
    setFields((current) => ({ ...current, [name]: value }));
  }

  return (
    <form className="space-y-3" action={submit}>
      {asset && <input type="hidden" name="id" value={asset.id} />}
      <fieldset disabled={pending} className="grid gap-3 sm:grid-cols-2">
        {(
          [
            ["name", "Asset name", "text", true],
            ["assetClass", "Asset class or description", "text", true],
            ["cost", "Purchase cost", "amount", true],
            ["dateInUse", "Date first used", "date", true],
            ["disposedOn", "Disposal date", "date", Boolean(fields.disposalProceeds)],
            ["disposalProceeds", "Disposal proceeds", "amount", Boolean(fields.disposedOn)],
          ] as const
        ).map(([name, label, type, required]) => {
          const input = {
            id: `${id}-${name}`,
            name,
            required,
            value: fields[name],
            "aria-describedby":
              name === "disposedOn" || name === "disposalProceeds"
                ? `${id}-disposal-help`
                : undefined,
          };
          return (
            <div key={name} className="grid gap-2">
              <Label htmlFor={input.id}>{label}</Label>
              {type === "amount" ? (
                <AmountInput {...input} onValueChange={(value) => update(name, value)} />
              ) : (
                <Input
                  {...input}
                  type={type}
                  min={name === "disposedOn" ? fields.dateInUse : undefined}
                  max={type === "date" ? today : undefined}
                  onChange={(event) => update(name, event.target.value)}
                />
              )}
            </div>
          );
        })}
        <p id={`${id}-disposal-help`} className="text-sm text-muted-foreground sm:col-span-2">
          Leave both disposal fields blank if you still have the asset. If you disposed of it
          without receiving money, enter 0 for proceeds.
        </p>
      </fieldset>
      <Feedback state={state} />
      <Button type="submit" disabled={pending}>
        {asset ? "Update asset" : "Record asset"}
      </Button>
    </form>
  );
}

export function AuditedProfitForm({
  slug,
  year,
  amount,
}: {
  slug: string;
  year: string;
  amount?: string;
}) {
  const id = useId();
  const [state, submit, pending] = useActionState(saveAuditedProfit.bind(null, slug, year), {});
  return (
    <form action={submit} className="space-y-3">
      <div className="grid gap-2">
        <Label htmlFor={id}>Accounting profit or loss from audited statements</Label>
        <AmountInput id={id} name="profit" signed defaultValue={amount} />
      </div>
      <Feedback state={state} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" name="basis" value="audited" disabled={pending}>
          Use audited profit
        </Button>
        {amount !== undefined && (
          <Button type="submit" name="basis" value="posted" disabled={pending} variant="outline">
            Use posted documents
          </Button>
        )}
      </div>
    </form>
  );
}

export function CitAdjustmentForm({
  slug,
  year,
  row,
}: {
  slug: string;
  year: string;
  row?: { id: string; kind: keyof typeof adjustmentLabels; description: string; amount: string };
}) {
  const id = useId();
  const [state, submit, pending] = useActionState(saveCitAdjustment.bind(null, slug, year), {});
  return (
    <form action={submit} className="space-y-3">
      {row && <input type="hidden" name="id" value={row.id} />}
      <fieldset disabled={pending} className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor={`${id}-kind`}>Adjustment type</Label>
          <select name="kind" id={`${id}-kind`} className={selectClass} defaultValue={row?.kind}>
            {Object.entries(adjustmentLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${id}-amount`}>Adjustment amount</Label>
          <AmountInput name="amount" id={`${id}-amount`} required defaultValue={row?.amount} />
        </div>
        <div className="grid gap-2 sm:col-span-2">
          <Label htmlFor={`${id}-description`}>Reason</Label>
          <Input
            name="description"
            id={`${id}-description`}
            maxLength={200}
            required
            defaultValue={row?.description}
          />
        </div>
      </fieldset>
      <Feedback state={state} />
      <Button type="submit" disabled={pending}>
        Save adjustment
      </Button>
    </form>
  );
}

export function InstalmentForm({
  slug,
  year,
  today,
  dates,
}: {
  slug: string;
  year: string;
  today: string;
  dates: string[];
}) {
  const id = useId();
  const [state, submit, pending] = useActionState(recordCitInstalment.bind(null, slug, year), {});
  return (
    <form action={submit} className="space-y-3">
      <fieldset disabled={pending} className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor={`${id}-slot`}>Instalment</Label>
          <select name="slot" id={`${id}-slot`} className={selectClass}>
            {dates.map((date, index) => (
              <option key={date} value={index + 1}>
                {index + 1} · {date}
              </option>
            ))}
          </select>
        </div>
        {[
          ["paidOn", "Date paid", "date"],
          ["amount", "Amount paid", "text"],
          ["reference", "IRD payment reference", "text"],
        ].map(([name, label, type]) => {
          const Field = name === "amount" ? AmountInput : Input;
          return (
            <div key={name} className="grid gap-2">
              <Label htmlFor={`${id}-${name}`}>{label}</Label>
              <Field
                name={name}
                id={`${id}-${name}`}
                type={type}
                required
                max={type === "date" ? today : undefined}
                defaultValue={type === "date" ? today : undefined}
                maxLength={name === "reference" ? 100 : undefined}
              />
            </div>
          );
        })}
      </fieldset>
      <Feedback state={state} />
      <Button type="submit" disabled={pending}>
        Record instalment payment
      </Button>
    </form>
  );
}
