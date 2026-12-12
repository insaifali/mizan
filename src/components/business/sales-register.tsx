"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { AmountInput } from "@/components/ui/amount-input";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { ssclOptions, vatTreatments, type SalesLineInput } from "@/lib/business/sales";
import { formatMoney } from "@/lib/money";
import { changeSalesStatus, saveSalesInvoice } from "@/server/business/sales";
import { businessSheet } from "./party-directory";

export type SaleRow = {
  id: string;
  number: string;
  party: { id: string; name: string };
  originalInvoice: { id: string; number: string } | null;
  issueDate: string;
  updatedAt: string;
  netTotal: string;
  vatTotal: string;
  grossTotal: string;
  isCreditNote: boolean;
  pricesIncludeVat: boolean;
  status: "DRAFT" | "POSTED" | "VOID";
  voidReason: string | null;
  sources: { id: string; label: string; href: string }[];
  lines: (SalesLineInput & { net: string; vat: string })[];
};

type Editor =
  | { mode: "new" }
  | { mode: "credit"; row: SaleRow }
  | { mode: "edit"; row: SaleRow }
  | { mode: "view"; row: SaleRow }
  | { mode: "void"; row: SaleRow };
const selectClass = "min-h-11 w-full rounded-lg border bg-panel-raised px-3 text-sm";
const statusLabels = { DRAFT: "Draft", POSTED: "Posted", VOID: "Void" };
const emptyLine: SalesLineInput = {
  description: "",
  quantity: "1",
  unitPrice: "",
  vatTreatment: "STANDARD",
  ssclActivity: "NOT_APPLICABLE",
};

function packet(input: unknown) {
  const form = new FormData();
  form.set("payload", JSON.stringify(input));
  return form;
}

export function SalesRegister({
  slug,
  rows,
  customers,
  currency,
  today,
  canEdit,
}: {
  slug: string;
  rows: SaleRow[];
  customers: { id: string; name: string }[];
  currency: string;
  today: string;
  canEdit: boolean;
}) {
  const [editor, setEditor] = useState<Editor | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState("");
  const money = (value: string) => formatMoney(value, currency, "en-LK");
  const row = editor && "row" in editor ? editor.row : null;
  const mode = editor?.mode;
  const title =
    mode === "new"
      ? "New invoice"
      : mode === "credit"
        ? "New credit note"
        : mode === "edit"
          ? `Edit ${row?.number}`
          : mode === "void"
            ? `Void ${row?.number}`
            : row?.number;
  function open(next: Editor) {
    setError("");
    setFeedback("");
    setEditor(next);
  }
  async function perform(
    operation: () => Promise<{ success?: boolean; error?: string }>,
    message: string,
  ) {
    setError("");
    setPending(true);
    try {
      const result = await operation();
      if (result.success) {
        setEditor(null);
        setFeedback(message);
      } else setError(result.error ?? "Could not save the sales document.");
    } catch {
      setError("Could not save the sales document. Check your access and try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      {canEdit &&
        (customers.length ? (
          <Button type="button" className="self-start" onClick={() => open({ mode: "new" })}>
            New invoice
          </Button>
        ) : (
          <Button asChild className="self-start">
            <Link href={`/b/${slug}/customers`}>Add a customer first</Link>
          </Button>
        ))}
      {feedback && (
        <p role="status" className="text-sm text-muted-foreground">
          {feedback}
        </p>
      )}
      <section className="panel" aria-label="Sales documents">
        {rows.length ? (
          <ul className="divide-y">
            {rows.map((sale) => (
              <li
                key={sale.id}
                className="grid grid-cols-2 items-start gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)_auto_auto] sm:items-center"
              >
                <div className="min-w-0">
                  <p className="font-medium wrap-anywhere">{sale.number}</p>
                  <p className="text-sm wrap-anywhere text-muted-foreground">{sale.party.name}</p>
                </div>
                <div className="justify-self-end text-right sm:justify-self-start sm:text-left">
                  <p className="text-sm">{sale.issueDate}</p>
                  <span className="inline-block rounded-full border px-2 py-0.5 text-xs text-muted-foreground">
                    {statusLabels[sale.status]}
                  </span>
                </div>
                <p className="font-medium whitespace-nowrap tabular-nums">
                  {money(sale.grossTotal)}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  aria-label={`View ${sale.number}`}
                  className="justify-self-end"
                  onClick={() => open({ mode: "view", row: sale })}
                >
                  View
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="p-5 text-sm text-muted-foreground">No sales documents found.</p>
        )}
      </section>
      <Sheet
        open={editor !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen && !pending) setEditor(null);
        }}
      >
        <SheetContent side="bottom" className={businessSheet}>
          <SheetHeader className="pr-16">
            <SheetTitle>{title ?? "Sales document"}</SheetTitle>
            <SheetDescription>
              {mode === "view"
                ? "Review the saved lines and totals."
                : "Business VAT estimates use the enacted rate for the issue date."}
            </SheetDescription>
          </SheetHeader>
          {editor &&
            (editor.mode === "new" || editor.mode === "edit" || editor.mode === "credit") && (
              <SaleEditor
                key={`${editor.mode}-${row?.id ?? "new"}`}
                editor={editor}
                customers={customers}
                today={today}
                currency={currency}
                pending={pending}
                onSave={(input) =>
                  perform(
                    () => saveSalesInvoice(slug, packet(input)),
                    editor.mode === "edit" ? "Sales document updated." : "Draft saved.",
                  )
                }
              />
            )}
          {editor?.mode === "view" && (
            <div className="grid gap-4 px-4 pb-5">
              <Link
                className="inline-flex min-h-11 items-center justify-self-start underline"
                href={`/b/${slug}/attachments/sales/${editor.row.id}`}
              >
                Attachments
              </Link>
              <div className="flex flex-wrap justify-between gap-3">
                <div>
                  <p className="font-medium wrap-anywhere">{editor.row.party.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {editor.row.issueDate} · {statusLabels[editor.row.status]}
                  </p>
                  {editor.row.originalInvoice && (
                    <p className="text-sm text-muted-foreground">
                      Credit for {editor.row.originalInvoice.number}
                    </p>
                  )}
                </div>
                <p className="text-sm text-muted-foreground">
                  {editor.row.pricesIncludeVat ? "Prices include VAT" : "Prices exclude VAT"}
                </p>
              </div>
              <ul className="divide-y rounded-lg border px-3">
                {editor.row.lines.map((line, index) => (
                  <li key={index} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
                    <div className="min-w-0">
                      <p className="wrap-anywhere">{line.description}</p>
                      <p className="text-muted-foreground">
                        {line.quantity} × {money(line.unitPrice)} ·{" "}
                        {vatTreatments[line.vatTreatment]}
                      </p>
                    </div>
                    <p className="text-muted-foreground">VAT {money(line.vat)}</p>
                  </li>
                ))}
              </ul>
              <dl className="grid grid-cols-2 gap-2 text-sm">
                <dt>Net</dt>
                <dd className="text-right tabular-nums">{money(editor.row.netTotal)}</dd>
                <dt>VAT</dt>
                <dd className="text-right tabular-nums">{money(editor.row.vatTotal)}</dd>
                <dt className="font-medium">Total</dt>
                <dd className="text-right font-medium tabular-nums">
                  {money(editor.row.grossTotal)}
                </dd>
              </dl>
              {editor.row.sources.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
                  <span>VAT rule</span>
                  {editor.row.sources.map(({ id, label, href }) => (
                    <a
                      key={id}
                      href={href}
                      className="inline-flex min-h-11 items-center underline underline-offset-4"
                      target="_blank"
                      rel="noreferrer"
                    >
                      {label}
                    </a>
                  ))}
                </div>
              )}
              {editor.row.voidReason && (
                <p className="rounded-lg border p-3 text-sm wrap-anywhere">
                  Void reason: {editor.row.voidReason}
                </p>
              )}
              {canEdit && editor.row.status !== "VOID" && (
                <div className="flex flex-wrap gap-2">
                  {editor.row.status === "DRAFT" && (
                    <Button
                      type="button"
                      disabled={pending}
                      onClick={() =>
                        perform(
                          () =>
                            changeSalesStatus(
                              slug,
                              packet({
                                id: editor.row.id,
                                updatedAt: editor.row.updatedAt,
                                intent: "post",
                              }),
                            ),
                          "Sales document posted.",
                        )
                      }
                    >
                      Post document
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    disabled={pending}
                    onClick={() => open({ mode: "edit", row: editor.row })}
                  >
                    Edit document
                  </Button>
                  {editor.row.status === "POSTED" && !editor.row.isCreditNote && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={pending}
                      onClick={() => open({ mode: "credit", row: editor.row })}
                    >
                      New credit note
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={pending}
                    onClick={() => open({ mode: "void", row: editor.row })}
                  >
                    Void document
                  </Button>
                </div>
              )}
            </div>
          )}
          {editor?.mode === "void" && (
            <form
              className="grid gap-3 px-4 pb-5"
              onSubmit={(event) => {
                event.preventDefault();
                const reason = new FormData(event.currentTarget).get("reason");
                void perform(
                  () =>
                    changeSalesStatus(
                      slug,
                      packet({
                        id: editor.row.id,
                        updatedAt: editor.row.updatedAt,
                        intent: "void",
                        reason,
                      }),
                    ),
                  "Sales document voided.",
                );
              }}
            >
              <label className="grid gap-2 text-sm">
                Reason for voiding
                <Input name="reason" required minLength={3} maxLength={300} />
              </label>
              <Button
                type="submit"
                className="justify-self-start"
                variant="destructive"
                disabled={pending}
              >
                Confirm void
              </Button>
            </form>
          )}
          {error && (
            <p role="alert" className="px-4 pb-5 text-sm text-danger">
              {error}
            </p>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}

function SaleEditor({
  editor,
  customers,
  today,
  currency,
  pending,
  onSave,
}: {
  editor: Extract<Editor, { mode: "new" }> | { mode: "edit" | "credit"; row: SaleRow };
  customers: { id: string; name: string }[];
  today: string;
  currency: string;
  pending: boolean;
  onSave: (input: unknown) => void;
}) {
  const original =
    editor.mode === "credit"
      ? editor.row
      : editor.mode === "edit"
        ? editor.row.originalInvoice
        : null;
  const saved = editor.mode === "edit" ? editor.row : null;
  const contact = editor.mode === "new" ? null : editor.row.party;
  const initialRows = saved?.lines.length ? saved.lines : [emptyLine];
  const [positions, setPositions] = useState(() => initialRows.map((_, i) => i));
  const [nextPosition, setNextPosition] = useState(initialRows.length);
  const choices =
    contact && !customers.some((customer) => customer.id === contact.id)
      ? [contact, ...customers]
      : customers;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const lines = positions.map((position) => ({
      description: form.get(`description-${position}`),
      quantity: form.get(`quantity-${position}`),
      unitPrice: form.get(`unitPrice-${position}`),
      vatTreatment: form.get(`vatTreatment-${position}`),
      ssclActivity: form.get(`ssclActivity-${position}`),
    }));
    onSave({
      id: saved?.id,
      updatedAt: saved?.updatedAt,
      partyId: original ? contact?.id : form.get("partyId"),
      issueDate: form.get("issueDate"),
      originalInvoiceId: original?.id,
      pricesIncludeVat: form.has("pricesIncludeVat"),
      lines,
    });
  }
  return (
    <form onSubmit={submit} className="grid gap-4 px-4 pb-5">
      {original ? (
        <p className="text-sm">
          Credit for <strong>{original.number}</strong> · {contact?.name}. Enter positive quantities
          and prices. Mizan records the credit as negative.
        </p>
      ) : (
        <label className="grid gap-2 text-sm">
          Customer
          <select
            name="partyId"
            required
            aria-label="Customer"
            defaultValue={contact?.id ?? ""}
            className={selectClass}
          >
            <option value="" disabled>
              Choose a customer
            </option>
            {choices.map((party) => (
              <option key={party.id} value={party.id}>
                {party.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="grid gap-2 text-sm">
        Issue date
        <Input name="issueDate" type="date" defaultValue={saved?.issueDate ?? today} required />
      </label>
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="pricesIncludeVat"
          defaultChecked={
            saved?.pricesIncludeVat ?? (editor.mode === "credit" && editor.row.pricesIncludeVat)
          }
          className="accent-primary"
        />
        Prices include VAT
      </label>
      {positions.map((position, index) => {
        const line = initialRows[position] ?? emptyLine;
        return (
          <fieldset key={position} className="grid gap-3 rounded-lg border p-3">
            <legend className="px-1 text-sm font-medium">Line {index + 1}</legend>
            <label className="grid gap-2 text-sm">
              Description
              <Input
                name={`description-${position}`}
                defaultValue={line.description}
                required
                maxLength={250}
              />
            </label>
            <div className="grid min-w-0 grid-cols-2 gap-2">
              <label className="grid min-w-0 gap-2 text-sm">
                Quantity
                <AmountInput
                  name={`quantity-${position}`}
                  defaultValue={line.quantity}
                  required
                  maxLength={15}
                />
              </label>
              <label className="grid min-w-0 gap-2 text-sm">
                Unit price ({currency})
                <AmountInput
                  name={`unitPrice-${position}`}
                  defaultValue={line.unitPrice}
                  required
                  maxLength={17}
                />
              </label>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-2 text-sm">
                VAT treatment
                <select
                  aria-label="VAT treatment"
                  name={`vatTreatment-${position}`}
                  className={selectClass}
                  defaultValue={line.vatTreatment}
                >
                  {Object.entries(vatTreatments).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-2 text-sm">
                SSCL activity
                <select
                  aria-label="SSCL activity"
                  name={`ssclActivity-${position}`}
                  className={selectClass}
                  defaultValue={line.ssclActivity}
                >
                  {Object.entries(ssclOptions).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {positions.length > 1 && (
              <Button
                type="button"
                variant="ghost"
                className="justify-self-start"
                onClick={() => setPositions((rows) => rows.filter((value) => value !== position))}
              >
                Remove line {index + 1}
              </Button>
            )}
          </fieldset>
        );
      })}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={positions.length >= 50 || pending}
          onClick={() => {
            setPositions((rows) => [...rows, nextPosition]);
            setNextPosition((value) => value + 1);
          }}
        >
          Add line
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : saved ? "Save changes" : "Save draft"}
        </Button>
      </div>
    </form>
  );
}
