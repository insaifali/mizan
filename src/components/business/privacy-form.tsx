"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { changeDeletionRequest } from "@/server/business/privacy-actions";

export function PrivacyForm({
  slug,
  name,
  pendingDeletion,
}: {
  slug: string;
  name: string;
  pendingDeletion: boolean;
}) {
  const intent = pendingDeletion ? "cancel" : "request";
  const [state, submit, busy] = useActionState(changeDeletionRequest.bind(null, slug, intent), {});
  return (
    <form action={submit} className="space-y-3">
      {!pendingDeletion && (
        <label className="grid max-w-md gap-2">
          Type <strong>{name}</strong> to confirm
          <Input name="confirmation" maxLength={160} required disabled={busy} autoComplete="off" />
        </label>
      )}
      <Button type="submit" variant={pendingDeletion ? "outline" : "destructive"} disabled={busy}>
        {pendingDeletion ? "Cancel deletion request" : "Request deletion"}
      </Button>
      {state?.error && <p role="alert">{state.error}</p>}
      {state?.message && <p role="status">{state.message}</p>}
    </form>
  );
}
