"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { saveParty } from "@/server/business/parties";

export type PartyRow = {
  id: string;
  name: string;
  email: string | null;
  resident: boolean;
  isIndividual: boolean;
  isCustomer: boolean;
  isSupplier: boolean;
  tin: string | null;
  vatNumber: string | null;
};

export const businessSheet =
  "max-h-[95dvh] overflow-y-auto rounded-t-card sm:inset-y-0 sm:right-0 sm:left-auto sm:max-h-none sm:w-full sm:max-w-2xl sm:rounded-none sm:border-l";

export function PartyDirectory({
  slug,
  kind,
  rows,
  canEdit,
  canEditIdentifiers,
}: {
  slug: string;
  kind: "customers" | "suppliers";
  rows: PartyRow[];
  canEdit: boolean;
  canEditIdentifiers: boolean;
}) {
  const [selected, setSelected] = useState<PartyRow | null | undefined>();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const label = kind === "customers" ? "customer" : "supplier";
  function open(row: PartyRow | null) {
    setError("");
    setSelected(row);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const payload = new FormData();
    payload.set(
      "payload",
      JSON.stringify({
        id: selected?.id,
        name: form.get("name"),
        email: form.get("email"),
        resident: form.has("resident"),
        isIndividual: form.has("isIndividual"),
        isCustomer: form.has("isCustomer"),
        isSupplier: form.has("isSupplier"),
        tin: form.get("tin") ?? "",
        vatNumber: form.get("vatNumber") ?? "",
        clearTin: form.has("clearTin"),
        clearVatNumber: form.has("clearVatNumber"),
      }),
    );
    try {
      const saved = await saveParty(slug, payload);
      if (saved.success) setSelected(undefined);
      else setError(saved.error ?? "Could not save the contact.");
    } catch {
      setError("Could not save the contact. Check your access and try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      {canEdit && (
        <Button type="button" onClick={() => open(null)} className="self-start">
          Add {label}
        </Button>
      )}
      <section className="panel">
        {rows.length ? (
          <ul className="divide-y">
            {rows.map((row) => (
              <li
                key={row.id}
                className="grid gap-2 p-4 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_auto] sm:items-center"
              >
                <div className="min-w-0">
                  <p className="font-medium wrap-anywhere">{row.name}</p>
                  {row.email && (
                    <p className="text-sm wrap-anywhere text-muted-foreground">{row.email}</p>
                  )}
                </div>
                <p className="text-sm text-muted-foreground">
                  {row.resident ? "Resident" : "Non-resident"} ·{" "}
                  {row.isIndividual ? "Individual" : "Organisation"}
                  {row.isCustomer && row.isSupplier && " · Customer and supplier"}
                </p>
                {canEdit && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => open(row)}
                    aria-label={`Edit ${row.name}`}
                    className="justify-self-start"
                  >
                    Edit
                  </Button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="p-5 text-sm text-muted-foreground">No {kind} found.</p>
        )}
      </section>
      <Sheet
        open={selected !== undefined}
        onOpenChange={(isOpen) => {
          if (!isOpen && !pending) setSelected(undefined);
        }}
      >
        <SheetContent side="bottom" className={businessSheet}>
          <SheetHeader className="pr-16">
            <SheetTitle>{selected ? `Edit ${label}` : `Add ${label}`}</SheetTitle>
            <SheetDescription>
              Enter the contact details and choose how this workspace uses the contact.
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={submit} className="grid gap-4 px-4 pb-5" key={selected?.id ?? "new"}>
            <label className="grid gap-2 text-sm">
              Name
              <Input
                name="name"
                defaultValue={selected?.name}
                required
                minLength={2}
                maxLength={160}
              />
            </label>
            <label className="grid gap-2 text-sm">
              Email address
              <Input
                name="email"
                type="email"
                defaultValue={selected?.email ?? ""}
                maxLength={254}
              />
            </label>
            <div className="grid grid-cols-2 gap-x-3">
              {(
                [
                  ["isCustomer", "Customer", selected?.isCustomer ?? kind === "customers"],
                  ["isSupplier", "Supplier", selected?.isSupplier ?? kind === "suppliers"],
                  ["resident", "Resident", selected?.resident ?? true],
                  ["isIndividual", "Individual", selected?.isIndividual ?? false],
                ] as const
              ).map(([field, name, checked]) => (
                <label key={field} className="flex min-h-11 items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    name={field}
                    defaultChecked={checked}
                    className="accent-primary"
                  />
                  {name}
                </label>
              ))}
            </div>
            {canEditIdentifiers && (
              <div className="grid gap-4 sm:grid-cols-2">
                {(
                  [
                    ["tin", "TIN", "clearTin"],
                    ["vatNumber", "VAT number", "clearVatNumber"],
                  ] as const
                ).map(([field, name, clear]) => (
                  <div key={field}>
                    <label className="grid gap-2 text-sm">
                      {name}
                      <Input
                        name={field}
                        autoComplete="off"
                        placeholder={selected?.[field] ?? "Optional"}
                        maxLength={40}
                      />
                    </label>
                    {selected?.[field] && (
                      <label className="flex min-h-11 items-center gap-2 text-sm">
                        <input type="checkbox" name={clear} className="accent-primary" />
                        Remove saved {name}
                      </label>
                    )}
                  </div>
                ))}
              </div>
            )}
            {error && (
              <p role="alert" className="text-sm text-danger">
                {error}
              </p>
            )}
            <Button className="justify-self-start" disabled={pending}>
              {pending ? "Saving…" : "Save contact"}
            </Button>
          </form>
        </SheetContent>
      </Sheet>
    </>
  );
}
