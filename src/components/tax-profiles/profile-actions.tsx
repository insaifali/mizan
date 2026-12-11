"use client";

import { useRef, useState } from "react";
import { Check, Trash2 } from "lucide-react";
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
import { activateTaxProfile, deleteTaxProfile } from "@/server/tax-profiles";

export function ProfileActions({
  id,
  name,
  active,
  canDelete,
  canActivate,
}: {
  id: string;
  name: string;
  active: boolean;
  canDelete: boolean;
  canActivate: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const cancel = useRef<HTMLButtonElement>(null);

  async function apply(action: "activate" | "delete") {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await (action === "activate" ? activateTaxProfile(id) : deleteTaxProfile(id));
      if (!result.ok) {
        if (action === "delete") setError(result.message);
        else toast.error(result.message);
        return;
      }
      setOpen(false);
      toast.success(action === "activate" ? "Active tax profile changed." : "Tax profile deleted.");
    } catch {
      const message = "Could not update tax profiles. Reload to check their current state.";
      if (action === "delete") setError(message);
      else toast.error(message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {canActivate && !active && (
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => apply("activate")}
          aria-label={`Set active profile ${name}`}
        >
          <Check /> Set active
        </Button>
      )}
      {canDelete && (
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
            <Button variant="ghost" className="text-danger" aria-label={`Delete ${name}`}>
              <Trash2 /> Delete
            </Button>
          </DialogTrigger>
          <DialogContent
            showCloseButton={false}
            onOpenAutoFocus={(event) => {
              event.preventDefault();
              cancel.current?.focus();
            }}
          >
            <DialogHeader>
              <DialogTitle>Delete tax profile?</DialogTitle>
              <DialogDescription>
                This permanently removes {name}.
                {active && " You will need to select another active profile."}
              </DialogDescription>
            </DialogHeader>
            {error && (
              <p role="alert" className="text-sm text-danger">
                {error}
              </p>
            )}
            <DialogFooter>
              <Button ref={cancel} variant="outline" disabled={busy} onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button variant="destructive" disabled={busy} onClick={() => apply("delete")}>
                {busy ? "Deleting…" : "Delete profile"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
