"use client";

import { useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { assetSchema, liabilitySchema } from "@/lib/validation";
import { assetLabels, type AssetRow, type LiabilityRow } from "@/lib/wealth";
import { formatMoney, formatRate } from "@/lib/money";
import { deleteWealthRecord, saveAsset, saveLiability } from "@/server/wealth";

type Editor = ({ type: "asset"; row?: AssetRow } | { type: "liability"; row?: LiabilityRow }) & {
  delete?: boolean;
};
const mobileQuery = "(max-width: 639px)";

function subscribeMobile(listener: () => void) {
  const media = window.matchMedia(mobileQuery);
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}

function RecordForm({
  editor,
  currency,
  done,
}: {
  editor: Editor;
  currency: string;
  done: () => void;
}) {
  const asset = editor.type === "asset" ? editor.row : undefined;
  const liability = editor.type === "liability" ? editor.row : undefined;
  const [kind, setKind] = useState<AssetRow["kind"]>(asset?.kind ?? "CASH");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const metal = kind === "GOLD" || kind === "SILVER";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    setError("");
    setBusy(true);
    try {
      let result;
      if (editor.delete && editor.row) {
        result = await deleteWealthRecord({ type: editor.type, id: editor.row.id });
      } else if (editor.type === "asset") {
        const karat = form.get("karat");
        const parsed = assetSchema.safeParse({
          kind,
          label: form.get("label"),
          amount: form.get("amount"),
          grams: form.get("grams"),
          karat: karat ? Number(karat) : undefined,
          purity: form.get("purity") || null,
          zakatable: form.has("zakatable"),
        });
        if (!parsed.success) {
          setError(parsed.error.issues[0].message);
          return;
        }
        result = await saveAsset(parsed.data, asset?.id);
      } else {
        const parsed = liabilitySchema.safeParse({
          label: form.get("label"),
          amount: form.get("amount"),
          dueWithinYear: form.has("dueWithinYear"),
        });
        if (!parsed.success) {
          setError(parsed.error.issues[0].message);
          return;
        }
        result = await saveLiability(parsed.data, liability?.id);
      }
      if (!result.ok) {
        setError(result.message);
        return;
      }
      toast.success(editor.delete ? "Record deleted." : "Record saved.");
      done();
    } catch {
      setError("Could not update this record. Reload Wealth to check its current state.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className="px-5 py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
    >
      <fieldset disabled={busy} className="grid min-w-0 gap-4">
        {!editor.delete && (
          <>
            <div className="grid gap-2">
              <Label htmlFor="wealth-label">Name</Label>
              <Input id="wealth-label" name="label" defaultValue={editor.row?.label} required />
            </div>
            {editor.type === "asset" && (
              <div className="grid gap-2">
                <Label htmlFor="wealth-kind">Asset type</Label>
                <select
                  id="wealth-kind"
                  value={kind}
                  onChange={(event) => setKind(event.target.value as AssetRow["kind"])}
                  className="h-11 rounded-lg border border-input bg-panel-raised px-3 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  {Object.entries(assetLabels).map(([value, label]) => (
                    <option value={value} key={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {editor.type === "asset" && metal ? (
              <div className="grid grid-cols-2 gap-3">
                <div className="grid content-start gap-2">
                  <Label htmlFor="wealth-grams">Weight (g)</Label>
                  <Input
                    id="wealth-grams"
                    name="grams"
                    inputMode="decimal"
                    defaultValue={asset?.grams ?? ""}
                    required
                  />
                </div>
                {kind === "GOLD" ? (
                  <div className="grid gap-2">
                    <Label htmlFor="wealth-karat">Gold karat</Label>
                    <Input
                      key="karat"
                      id="wealth-karat"
                      name="karat"
                      inputMode="numeric"
                      defaultValue={asset?.karat ?? ""}
                      placeholder="24"
                    />
                    <p className="text-xs text-muted-foreground">Leave blank for pure gold.</p>
                  </div>
                ) : (
                  <div className="grid gap-2">
                    <Label htmlFor="wealth-purity">Silver purity</Label>
                    <Input
                      key="purity"
                      id="wealth-purity"
                      name="purity"
                      inputMode="decimal"
                      defaultValue={asset?.purity ?? ""}
                      placeholder="1.0000"
                    />
                    <p className="text-xs text-muted-foreground">
                      Use 0.925 for sterling. Leave blank for pure silver.
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="grid gap-2">
                <Label htmlFor="wealth-amount">Amount ({currency})</Label>
                <Input
                  id="wealth-amount"
                  name="amount"
                  inputMode="decimal"
                  defaultValue={
                    editor.type === "asset" ? (asset?.amount ?? "") : (liability?.amount ?? "")
                  }
                  required
                />
              </div>
            )}
            <label className="flex min-h-11 items-center gap-3 rounded-lg border bg-panel-raised px-3 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                name={editor.type === "asset" ? "zakatable" : "dueWithinYear"}
                defaultChecked={
                  editor.type === "asset"
                    ? (asset?.zakatable ?? true)
                    : (liability?.dueWithinYear ?? true)
                }
              />
              {editor.type === "asset" ? "Include in zakatable wealth" : "Due within a year"}
            </label>
          </>
        )}
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2 border-t pt-4">
          <Button type="button" variant="outline" onClick={done}>
            Cancel
          </Button>
          <Button type="submit" variant={editor.delete ? "destructive" : "default"} disabled={busy}>
            {busy
              ? "Saving…"
              : editor.delete
                ? "Delete record"
                : editor.row
                  ? "Save changes"
                  : `Add ${editor.type}`}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}

export function WealthRecords({
  assets,
  liabilities,
  currency,
  locale,
  priceCard,
}: {
  assets: AssetRow[];
  liabilities: LiabilityRow[];
  currency: string;
  locale: string;
  priceCard: ReactNode;
}) {
  const [editor, setEditor] = useState<Editor | null>(null);
  const [open, setOpen] = useState(false);
  const [version, setVersion] = useState(0);
  const trigger = useRef<HTMLElement | null>(null);
  const mobile = useSyncExternalStore(
    subscribeMobile,
    () => window.matchMedia(mobileQuery).matches,
    () => false,
  );
  const money = (amount: string) => formatMoney(amount, currency, locale);
  const grams = new Intl.NumberFormat(locale, { maximumFractionDigits: 3 });

  function show(next: Editor, element: HTMLElement) {
    trigger.current = element;
    setEditor(next);
    setVersion((value) => value + 1);
    setOpen(true);
  }

  function actions(next: Editor, label: string) {
    return (
      <div className="flex justify-end">
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Edit ${label}`}
          onClick={(event) => show(next, event.currentTarget)}
        >
          <Pencil />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="text-danger"
          aria-label={`Delete ${label}`}
          onClick={(event) => show({ ...next, delete: true }, event.currentTarget)}
        >
          <Trash2 />
        </Button>
      </div>
    );
  }

  return (
    <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(17rem,0.55fr)]">
      <section className="panel min-w-0 overflow-hidden" aria-labelledby="assets-title">
        <header className="flex flex-wrap items-center justify-between gap-2 p-4 sm:p-5">
          <div>
            <h2 id="assets-title" className="text-lg font-medium">
              Assets
            </h2>
            <p className="text-sm text-muted-foreground">
              Cash, accounts, metals, and other holdings
            </p>
          </div>
          <Button
            className="rounded-full"
            onClick={(event) => show({ type: "asset" }, event.currentTarget)}
          >
            <Plus /> Add asset
          </Button>
        </header>
        {assets.length ? (
          <table className="block w-full text-sm sm:table">
            <thead className="hidden border-y text-left text-xs text-muted-foreground sm:table-header-group">
              <tr>
                <th className="py-3 pl-4 font-medium" scope="col">
                  Asset
                </th>
                <th className="px-2 text-right font-medium" scope="col">
                  Amount / weight
                </th>
                <th className="px-2 font-medium" scope="col">
                  Zakat
                </th>
                <th className="pr-4 text-right font-medium" scope="col">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="block sm:table-row-group">
              {assets.map((asset) => (
                <tr
                  key={asset.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 border-t px-4 py-2 hover:bg-panel-raised sm:table-row sm:p-0"
                >
                  <td className="col-start-1 row-start-1 font-medium wrap-anywhere sm:py-3 sm:pl-4">
                    {asset.label}
                    <span className="block text-xs font-normal text-muted-foreground">
                      {assetLabels[asset.kind]}
                    </span>
                  </td>
                  <td className="col-start-2 row-start-1 text-right tabular-nums sm:px-2">
                    {asset.kind === "GOLD" || asset.kind === "SILVER" ? (
                      <>
                        {asset.grams === null ? "—" : `${grams.format(Number(asset.grams))} g`}
                        <span className="block text-xs text-muted-foreground">
                          {asset.kind === "GOLD"
                            ? `${asset.karat ?? 24} karat`
                            : `${formatRate(asset.purity ?? "1")} pure`}
                        </span>
                      </>
                    ) : asset.amount === null ? (
                      "—"
                    ) : (
                      money(asset.amount)
                    )}
                  </td>
                  <td className="col-start-1 row-start-2 self-center text-xs text-muted-foreground sm:px-2">
                    {asset.zakatable ? "Included" : "Excluded"}
                  </td>
                  <td className="col-start-2 row-start-2 sm:pr-3">
                    {actions({ type: "asset", row: asset }, asset.label)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="border-t px-5 py-6 text-sm text-muted-foreground">
            No assets recorded yet.
          </p>
        )}
      </section>

      {priceCard}

      <section
        className="panel min-w-0 overflow-hidden lg:col-span-2"
        aria-labelledby="liabilities-title"
      >
        <header className="flex flex-wrap items-center justify-between gap-2 p-4 sm:p-5">
          <div>
            <h2 id="liabilities-title" className="text-lg font-medium">
              Liabilities
            </h2>
            <p className="text-sm text-muted-foreground">
              Record debts and note which are due within a year.
            </p>
          </div>
          <Button
            className="rounded-full"
            onClick={(event) => show({ type: "liability" }, event.currentTarget)}
          >
            <Plus /> Add liability
          </Button>
        </header>
        {liabilities.length ? (
          <table className="block w-full text-sm sm:table">
            <thead className="hidden border-y text-left text-xs text-muted-foreground sm:table-header-group">
              <tr>
                <th className="py-3 pl-4 font-medium" scope="col">
                  Liability
                </th>
                <th className="px-2 text-right font-medium" scope="col">
                  Amount
                </th>
                <th className="px-2 font-medium" scope="col">
                  Due within a year
                </th>
                <th className="pr-4 text-right font-medium" scope="col">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="block sm:table-row-group">
              {liabilities.map((item) => (
                <tr
                  key={item.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 border-t px-4 py-2 hover:bg-panel-raised sm:table-row sm:p-0"
                >
                  <td className="col-start-1 row-start-1 font-medium wrap-anywhere sm:py-3 sm:pl-4">
                    {item.label}
                  </td>
                  <td className="col-start-2 row-start-1 text-right tabular-nums sm:px-2">
                    {money(item.amount)}
                  </td>
                  <td className="col-start-1 row-start-2 self-center text-xs text-muted-foreground sm:px-2">
                    {item.dueWithinYear ? "Due within a year" : "Longer-term"}
                  </td>
                  <td className="col-start-2 row-start-2 sm:pr-3">
                    {actions({ type: "liability", row: item }, item.label)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="border-t px-5 py-6 text-sm text-muted-foreground">
            No liabilities recorded yet.
          </p>
        )}
      </section>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side={mobile ? "bottom" : "right"}
          className="max-h-[92dvh] gap-0 overflow-y-auto rounded-t-card data-[state=closed]:duration-150 data-[state=open]:duration-200 sm:max-h-dvh sm:max-w-md sm:rounded-none"
          onCloseAutoFocus={(event) => {
            if (trigger.current?.isConnected) {
              event.preventDefault();
              trigger.current.focus();
            }
          }}
        >
          {editor && (
            <>
              <SheetHeader className="border-b px-5 py-5 pr-16">
                <SheetTitle className="text-xl font-medium">
                  {editor.delete
                    ? `Delete ${editor.type}?`
                    : editor.row
                      ? `Edit ${editor.type}`
                      : `Add ${editor.type}`}
                </SheetTitle>
                <SheetDescription>
                  {editor.delete
                    ? `This removes “${editor.row?.label}” from your wealth records.`
                    : "Enter the details to use in your wealth records."}
                </SheetDescription>
              </SheetHeader>
              <RecordForm
                key={version}
                editor={editor}
                currency={currency}
                done={() => setOpen(false)}
              />
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
