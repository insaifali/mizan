"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { entityTypes, sectors, vatFrequencies } from "@/lib/business/workspaces";
import { createBusinessWorkspace } from "@/server/business/workspaces";

const selectClass =
  "min-h-11 w-full rounded-lg border bg-panel-raised px-3 text-sm outline-2 outline-offset-2 outline-transparent focus-visible:outline-ring";

export function BusinessOnboardingForm({ intent }: { intent: "initial" | "add" }) {
  const [state, action, pending] = useActionState(createBusinessWorkspace, {});
  const [vatRegistered, setVatRegistered] = useState(false);

  return (
    <form action={action} className="panel grid gap-4 p-4 sm:p-5">
      <input type="hidden" name="intent" value={intent} />
      <h2 className="text-xl font-medium">Business details</h2>
      <div className="grid gap-2">
        <Label htmlFor="legalName">Legal business name</Label>
        <Input
          id="legalName"
          name="legalName"
          autoComplete="organization"
          minLength={2}
          maxLength={160}
          defaultValue={state.values?.legalName}
          required
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="entityType">Entity type</Label>
          <select
            className={selectClass}
            id="entityType"
            name="entityType"
            defaultValue={state.values?.entityType ?? ""}
            required
          >
            <option value="" disabled>
              Select entity type
            </option>
            {Object.entries(entityTypes).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="citSectorCode">Business sector</Label>
          <select
            className={selectClass}
            id="citSectorCode"
            name="citSectorCode"
            defaultValue={state.values?.citSectorCode ?? ""}
            required
          >
            <option value="" disabled>
              Select sector
            </option>
            {Object.entries(sectors).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <input
          type="checkbox"
          name="vatRegistered"
          checked={vatRegistered}
          onChange={(event) => setVatRegistered(event.currentTarget.checked)}
          className="size-4 accent-primary"
        />
        VAT registered
      </label>
      {vatRegistered && (
        <div className="grid gap-2">
          <Label htmlFor="vatFrequency">VAT filing frequency</Label>
          <select
            className={selectClass}
            id="vatFrequency"
            name="vatFrequency"
            defaultValue={state.values?.vatFrequency ?? ""}
            required
          >
            <option value="" disabled>
              Select frequency
            </option>
            {Object.entries(vatFrequencies).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
      )}
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <input
          type="checkbox"
          name="ssclRegistered"
          defaultChecked={Boolean(state.values?.ssclRegistered)}
          className="size-4 accent-primary"
        />
        SSCL registered
      </label>
      {state.error && (
        <p role="alert" className="text-sm text-danger">
          {state.error}
        </p>
      )}
      <Button type="submit" disabled={pending} className="justify-self-start">
        {pending ? "Creating workspace…" : "Create business workspace"}
      </Button>
    </form>
  );
}
