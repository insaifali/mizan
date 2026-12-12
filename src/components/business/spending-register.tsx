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
import { deductibilityLabels, inputVatLabels } from "@/lib/business/spending";
import { formatMoney } from "@/lib/money";
import {
  changeExpenseStatus,
  changePurchaseStatus,
  saveExpense,
  savePurchase,
} from "@/server/business/spending";
import { businessSheet } from "./party-directory";

type Deduction = keyof typeof deductibilityLabels;
type Line = {
  description: string;
  net: string;
  vat: string;
  inputVatStatus: keyof typeof inputVatLabels;
  isCapitalAsset: boolean;
  deductibility: Deduction;
  deductiblePct: string | null;
};
type Common = {
  id: string;
  date: string;
  status: "DRAFT" | "POSTED" | "VOID";
  updatedAt: string;
  voidReason: string | null;
};
export type Purchase = Common & {
  kind: "purchases";
  number: string;
  party: { id: string; name: string };
  gross: string;
  vat: string;
  net: string;
  customsDeclDate: string | null;
  isImport: boolean;
  original: { id: string; number: string } | null;
  isDebitNote: boolean;
  lines: Line[];
};
export type Expense = Common & {
  kind: "expenses";
  category: string;
  description: string | null;
  amount: string;
  deductibility: Deduction;
  deductiblePct: string | null;
};
type Row = Purchase | Expense;
const status = { DRAFT: "Draft", POSTED: "Posted", VOID: "Void" };
const select = "min-h-11 w-full rounded-lg border bg-panel-raised px-3 text-sm";

function DeductionFields({
  name,
  initial,
  pct,
}: {
  name: string;
  initial?: Deduction;
  pct?: string | null;
}) {
  const [value, setValue] = useState<Deduction>(initial ?? "NONE");
  return (
    <div className="grid gap-2">
      <label className="grid gap-2 text-sm">
        Deductibility
        <select
          name={name}
          aria-label="Deductibility"
          className={select}
          value={value}
          onChange={(event) => setValue(event.target.value as Deduction)}
        >
          {Object.entries(deductibilityLabels).map(([option, label]) => (
            <option value={option} key={option}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {value === "PARTIAL" && (
        <label className="grid gap-2 text-sm">
          Deductible percentage
          <AmountInput
            name={name + "-pct"}
            grouped={false}
            defaultValue={pct ?? ""}
            required
            maxLength={6}
          />
        </label>
      )}
    </div>
  );
}

function values(form: FormData, name: string) {
  return { deductibility: form.get(name), deductiblePct: form.get(name + "-pct") ?? undefined };
}

function PurchaseForm({
  current,
  debit,
  suppliers,
  today,
  currency,
  pending,
  onSave,
}: {
  current?: Purchase;
  debit?: Purchase;
  suppliers: { id: string; name: string }[];
  today: string;
  currency: string;
  pending: boolean;
  onSave: (data: unknown) => void;
}) {
  const [isImport, setImport] = useState(current?.isImport ?? false);
  const initialLines = current?.lines.length ? current.lines : [null];
  const [positions, setPositions] = useState(() => initialLines.map((_, i) => i));
  const [next, nextId] = useState(initialLines.length);
  const linked = debit ?? current?.original;
  const contact = (debit ?? current)?.party;
  const options =
    contact && !suppliers.some(({ id }) => id === contact.id) ? [contact, ...suppliers] : suppliers;
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    onSave({
      id: current?.id,
      updatedAt: current?.updatedAt,
      originalInvoiceId: linked?.id,
      partyId: linked ? contact?.id : form.get("supplier"),
      supplierInvoiceNo: form.get("number"),
      invoiceDate: form.get("date"),
      isImport,
      customsDeclDate: form.get("customs") || undefined,
      lines: positions.map((id) => ({
        description: form.get(`description-${id}`),
        net: form.get(`net-${id}`),
        vat: form.get(`vat-${id}`) || "0",
        inputVatStatus: form.get(`claim-${id}`),
        isCapitalAsset: form.has(`capital-${id}`),
        ...values(form, `deduction-${id}`),
      })),
    });
  }
  return (
    <form className="grid gap-4 px-4 pb-5" onSubmit={submit}>
      {linked ? (
        <p className="text-sm">
          Debit note for {linked.number} · {contact?.name}. Enter the additional amount charged by
          the supplier.
        </p>
      ) : (
        <label className="grid gap-2 text-sm">
          Supplier
          <select
            name="supplier"
            aria-label="Supplier"
            className={select}
            defaultValue={contact?.id ?? ""}
            required
          >
            <option value="" disabled>
              Choose a supplier
            </option>
            {options.map((supplier) => (
              <option key={supplier.id} value={supplier.id}>
                {supplier.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-2 text-sm">
          Supplier document number
          <Input name="number" required maxLength={80} defaultValue={current?.number ?? ""} />
        </label>
        <label className="grid gap-2 text-sm">
          Invoice date
          <Input name="date" type="date" defaultValue={current?.date ?? today} required />
        </label>
      </div>
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={isImport}
          onChange={(event) => setImport(event.target.checked)}
        />{" "}
        Import
      </label>
      {isImport && (
        <label className="grid gap-2 text-sm">
          Customs declaration date
          <Input
            name="customs"
            type="date"
            defaultValue={current?.customsDeclDate ?? ""}
            required
          />
        </label>
      )}
      {positions.map((id, index) => {
        const line = initialLines[id];
        return (
          <fieldset key={id} className="grid gap-3 rounded-lg border p-3">
            <legend className="px-1 text-sm font-medium">Line {index + 1}</legend>
            <label className="grid gap-2 text-sm">
              Description
              <Input
                name={`description-${id}`}
                defaultValue={line?.description ?? ""}
                maxLength={250}
                required
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="grid min-w-0 gap-2 text-sm">
                Amount before VAT ({currency})
                <AmountInput
                  name={`net-${id}`}
                  defaultValue={line?.net ?? ""}
                  maxLength={17}
                  required
                />
              </label>
              <label className="grid min-w-0 gap-2 text-sm">
                VAT on bill ({currency})
                <AmountInput
                  name={`vat-${id}`}
                  defaultValue={line?.vat ?? ""}
                  placeholder="0.00"
                  maxLength={17}
                />
              </label>
            </div>
            <label className="grid gap-2 text-sm">
              Input VAT
              <select
                className={select}
                name={`claim-${id}`}
                aria-label="Input VAT"
                defaultValue={line?.inputVatStatus ?? "NOT_CLAIMABLE"}
              >
                {Object.entries(inputVatLabels).map(([option, label]) => (
                  <option key={option} value={option}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <details className="rounded-lg border px-3">
              <summary className="flex min-h-11 cursor-pointer items-center text-sm">
                Capital asset and deductibility
              </summary>
              <div className="grid gap-2 pb-3">
                <label className="flex min-h-11 items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    name={`capital-${id}`}
                    defaultChecked={line?.isCapitalAsset}
                  />{" "}
                  Capital asset
                </label>
                <DeductionFields
                  name={`deduction-${id}`}
                  initial={line?.deductibility}
                  pct={line?.deductiblePct}
                />
              </div>
            </details>
            {positions.length > 1 && (
              <Button
                type="button"
                variant="ghost"
                className="justify-self-start"
                onClick={() => setPositions((items) => items.filter((position) => position !== id))}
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
            setPositions((items) => [...items, next]);
            nextId(next + 1);
          }}
        >
          Add line
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : current ? "Save changes" : "Save draft"}
        </Button>
      </div>
    </form>
  );
}

function ExpenseForm({
  current,
  today,
  currency,
  pending,
  onSave,
}: {
  current?: Expense;
  today: string;
  currency: string;
  pending: boolean;
  onSave: (data: unknown, postNow: boolean) => void;
}) {
  return (
    <form
      className="grid gap-4 px-4 pb-5"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const postNow =
          (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "post";
        onSave(
          {
            id: current?.id,
            updatedAt: current?.updatedAt,
            date: form.get("date"),
            category: form.get("category"),
            description: form.get("description"),
            amount: form.get("amount"),
            ...values(form, "deduction"),
            postNow,
          },
          postNow,
        );
      }}
    >
      <label className="grid gap-2 text-sm">
        Category
        <Input
          name="category"
          required
          maxLength={80}
          placeholder="Rent, transport, utilities…"
          defaultValue={current?.category}
        />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-2 text-sm">
          Date
          <Input name="date" type="date" defaultValue={current?.date ?? today} required />
        </label>
        <label className="grid gap-2 text-sm">
          Amount ({currency})
          <AmountInput name="amount" defaultValue={current?.amount} maxLength={17} required />
        </label>
      </div>
      <label className="grid gap-2 text-sm">
        Note
        <Input name="description" defaultValue={current?.description ?? ""} maxLength={250} />
      </label>
      <DeductionFields
        name="deduction"
        initial={current?.deductibility}
        pct={current?.deductiblePct}
      />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant={current ? "default" : "outline"} disabled={pending}>
          {pending ? "Saving…" : current ? "Save changes" : "Save draft"}
        </Button>
        {!current && (
          <Button type="submit" value="post" disabled={pending}>
            Save and post
          </Button>
        )}
      </div>
    </form>
  );
}

export function SpendingRegister({
  slug,
  kind,
  rows,
  suppliers,
  today,
  currency,
  canEdit,
}: {
  slug: string;
  kind: "purchases" | "expenses";
  rows: Row[];
  suppliers: { id: string; name: string }[];
  today: string;
  currency: string;
  canEdit: boolean;
}) {
  const [editor, setEditor] = useState<{
    mode: "new" | "view" | "edit" | "debit" | "void";
    row?: Row;
  } | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const isPurchase = kind === "purchases";
  const label = isPurchase ? "purchase" : "expense";
  const row = editor?.row;
  const title = row ? (row.kind === "purchases" ? row.number : row.category) : "New " + label;
  const money = (amount: string) => formatMoney(amount, currency, "en-LK");

  function open(mode: NonNullable<typeof editor>["mode"], selected?: Row) {
    setError("");
    setFeedback("");
    setEditor({ mode, row: selected });
  }
  async function submit(data: unknown, statusChange: boolean, message: string) {
    const form = new FormData();
    form.set("payload", JSON.stringify(data));
    setError("");
    setPending(true);
    const action = isPurchase
      ? statusChange
        ? changePurchaseStatus
        : savePurchase
      : statusChange
        ? changeExpenseStatus
        : saveExpense;
    try {
      const result = await action(slug, form);
      if (result.success) {
        setEditor(null);
        setFeedback(message);
      } else setError(result.error ?? "Could not save the document.");
    } catch {
      setError("Could not save the document. Check your access and try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      {canEdit &&
        (isPurchase && !suppliers.length ? (
          <Button asChild className="self-start">
            <Link href={`/b/${slug}/suppliers`}>Add a supplier first</Link>
          </Button>
        ) : (
          <Button type="button" className="self-start" onClick={() => open("new")}>
            New {label}
          </Button>
        ))}
      {feedback && (
        <p role="status" className="text-sm text-muted-foreground">
          {feedback}
        </p>
      )}
      <section className="panel" aria-label={kind}>
        {rows.length ? (
          <ul className="divide-y">
            {rows.map((item) => (
              <li
                key={item.id}
                className="grid grid-cols-2 items-start gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_auto_auto_auto] sm:items-center"
              >
                <div className="min-w-0">
                  <p className="font-medium wrap-anywhere">
                    {item.kind === "purchases" ? item.number : item.category}
                  </p>
                  <p className="text-sm wrap-anywhere text-muted-foreground">
                    {item.kind === "purchases"
                      ? item.party.name
                      : deductibilityLabels[item.deductibility]}
                  </p>
                </div>
                <div className="justify-self-end text-right sm:text-left">
                  <p className="text-sm">{item.date}</p>
                  <span className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground">
                    {status[item.status]}
                  </span>
                </div>
                <p className="font-medium wrap-anywhere tabular-nums">
                  {money(item.kind === "purchases" ? item.gross : item.amount)}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  className="justify-self-end"
                  aria-label={`View ${item.kind === "purchases" ? item.number : item.category}`}
                  onClick={() => open("view", item)}
                >
                  View
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="p-5 text-sm text-muted-foreground">No {kind} recorded yet.</p>
        )}
      </section>
      <Sheet
        open={Boolean(editor)}
        onOpenChange={(isOpen) => {
          if (!isOpen && !pending) setEditor(null);
        }}
      >
        <SheetContent side="bottom" className={businessSheet}>
          <SheetHeader className="pr-16">
            <SheetTitle>
              {editor?.mode === "debit"
                ? "New debit note"
                : editor?.mode === "void"
                  ? `Void ${title}`
                  : editor?.mode === "edit"
                    ? `Edit ${title}`
                    : title}
            </SheetTitle>
            <SheetDescription>
              {isPurchase
                ? "Record the amounts shown on the supplier’s document."
                : "Record a cost paid directly by the business."}
            </SheetDescription>
          </SheetHeader>
          {editor &&
            ["new", "edit", "debit"].includes(editor.mode) &&
            (isPurchase ? (
              <PurchaseForm
                key={editor.mode}
                current={editor.mode === "edit" && row?.kind === "purchases" ? row : undefined}
                debit={editor.mode === "debit" && row?.kind === "purchases" ? row : undefined}
                suppliers={suppliers}
                today={today}
                currency={currency}
                pending={pending}
                onSave={(data) =>
                  void submit(
                    data,
                    false,
                    editor.mode === "edit" ? "Changes saved." : "Draft saved.",
                  )
                }
              />
            ) : (
              <ExpenseForm
                key={editor.mode}
                current={row?.kind === "expenses" ? row : undefined}
                today={today}
                currency={currency}
                pending={pending}
                onSave={(data, postNow) =>
                  void submit(
                    data,
                    false,
                    postNow
                      ? "Expense posted."
                      : editor.mode === "edit"
                        ? "Changes saved."
                        : "Draft saved.",
                  )
                }
              />
            ))}
          {editor?.mode === "view" && row && (
            <div className="grid gap-4 px-4 pb-5">
              <Link
                className="inline-flex min-h-11 items-center justify-self-start underline"
                href={`/b/${slug}/attachments/${row.kind}/${row.id}`}
              >
                Attachments
              </Link>
              <p className="text-sm text-muted-foreground">
                {row.date} · {status[row.status]}
              </p>
              {row.kind === "purchases" ? (
                <>
                  <p className="text-sm wrap-anywhere">
                    {row.party.name}
                    {row.original && ` · Debit note for ${row.original.number}`}
                    {row.isImport && ` · Customs ${row.customsDeclDate ?? "date unavailable"}`}
                  </p>
                  <ul className="divide-y rounded-lg border px-3">
                    {row.lines.map((line, i) => (
                      <li key={i} className="grid gap-1 py-3 text-sm">
                        <p className="font-medium wrap-anywhere">{line.description}</p>
                        <p className="text-muted-foreground">
                          {money(line.net)} net · {money(line.vat)} VAT ·{" "}
                          {inputVatLabels[line.inputVatStatus]}
                          {line.isCapitalAsset && " · Capital asset"}
                        </p>
                        <p className="text-muted-foreground">
                          {deductibilityLabels[line.deductibility]}
                          {line.deductiblePct && ` (${line.deductiblePct}%)`}
                        </p>
                      </li>
                    ))}
                  </ul>
                  <dl className="grid grid-cols-2 gap-2 text-sm">
                    <dt>Net</dt>
                    <dd className="text-right">{money(row.net)}</dd>
                    <dt>VAT</dt>
                    <dd className="text-right">{money(row.vat)}</dd>
                    <dt>Total</dt>
                    <dd className="text-right font-medium">{money(row.gross)}</dd>
                  </dl>
                </>
              ) : (
                <>
                  <p className="text-lg font-medium">{money(row.amount)}</p>
                  <p className="text-sm">
                    {deductibilityLabels[row.deductibility]}
                    {row.deductiblePct && ` (${row.deductiblePct}%)`}
                  </p>
                  {row.description && <p className="text-sm wrap-anywhere">{row.description}</p>}
                </>
              )}
              {row.voidReason && (
                <p className="rounded-lg border p-3 text-sm wrap-anywhere">
                  Void reason: {row.voidReason}
                </p>
              )}
              {canEdit && row.status !== "VOID" && (
                <div className="flex flex-wrap gap-2">
                  {row.status === "DRAFT" && (
                    <Button
                      type="button"
                      disabled={pending}
                      onClick={() =>
                        void submit(
                          { intent: "post", id: row.id, updatedAt: row.updatedAt },
                          true,
                          "Document posted.",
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
                    onClick={() => open("edit", row)}
                  >
                    Edit document
                  </Button>
                  {row.kind === "purchases" && row.status === "POSTED" && !row.isDebitNote && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={pending}
                      onClick={() => open("debit", row)}
                    >
                      New debit note
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={pending}
                    onClick={() => open("void", row)}
                  >
                    Void document
                  </Button>
                </div>
              )}
            </div>
          )}
          {editor?.mode === "void" && row && (
            <form
              className="grid gap-3 px-4 pb-5"
              onSubmit={(event) => {
                event.preventDefault();
                const reason = new FormData(event.currentTarget).get("reason");
                void submit(
                  { intent: "void", id: row.id, updatedAt: row.updatedAt, reason },
                  true,
                  "Document voided.",
                );
              }}
            >
              <label className="grid gap-2 text-sm">
                Reason for voiding
                <Input name="reason" minLength={3} maxLength={300} required />
              </label>
              <Button
                type="submit"
                variant="destructive"
                className="justify-self-start"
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
