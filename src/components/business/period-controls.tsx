"use client";

import { useActionState, useId } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { periodTransitions } from "@/lib/business/period-workflow";
import { changePeriod } from "@/server/business/period-actions";

const actionLabels = {
  prepare: "Send for review",
  review: "Mark reviewed",
  file: "Record filing",
  lock: "Lock period",
  reopen: "Reopen period",
};

export function PeriodControl({
  slug,
  tax,
  start,
  intent,
}: {
  slug: string;
  tax: string;
  start: string;
  intent: keyof typeof periodTransitions;
}) {
  const [state, submit, pending] = useActionState(changePeriod.bind(null, slug, tax, start), {});
  const id = useId();
  const detail =
    intent === "file"
      ? "IRD filing reference"
      : intent === "reopen"
        ? "Reason for reopening"
        : null;
  return (
    <form
      action={submit}
      className="space-y-3"
      onSubmit={(event) => {
        if (intent === "lock" && !window.confirm("Lock this filed period? It cannot be reopened."))
          event.preventDefault();
      }}
    >
      <input type="hidden" name="intent" value={intent} />
      {detail && (
        <div className="grid gap-2">
          <Label htmlFor={id}>{detail}</Label>
          <Input id={id} name="detail" required minLength={3} maxLength={300} />
        </div>
      )}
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
      <Button
        type="submit"
        disabled={pending}
        variant={intent === "reopen" ? "outline" : "default"}
      >
        {actionLabels[intent]}
      </Button>
    </form>
  );
}
