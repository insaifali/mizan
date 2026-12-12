"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { AmountInput } from "@/components/ui/amount-input";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { entrySelectClass, todayDateOnly } from "./entry-inputs";
import type { EntryCategory, EntryRow, EntryValues } from "@/lib/entries";
import { transactionSchema } from "@/lib/validation";
import { saveEntry } from "@/server/transactions";

function storageKey(accountId: string, type: EntryValues["type"]) {
  return `mizan:entry-category:${accountId}:${type}`;
}

function rememberedCategory(
  accountId: string,
  type: EntryValues["type"],
  categories: EntryCategory[],
) {
  try {
    const last = localStorage.getItem(storageKey(accountId, type));
    return (
      categories.find((category) => category.type === type && category.name === last)?.name ?? ""
    );
  } catch {
    return "";
  }
}

export function EntryForm({
  accountId,
  categories,
  currency,
  entry,
  onDone,
}: {
  accountId: string;
  categories: EntryCategory[];
  currency: string;
  entry?: EntryRow;
  onDone: () => void;
}) {
  const form = useForm<EntryValues>({
    resolver: zodResolver(transactionSchema),
    defaultValues: {
      date: entry?.date ?? todayDateOnly(),
      type: entry?.type ?? "INCOME",
      category: entry?.category ?? rememberedCategory(accountId, "INCOME", categories),
      amount: entry?.amount ?? "",
      taxable: entry?.type === "INCOME" ? entry.taxable : true,
      note: entry?.note ?? "",
    },
  });
  const type = useWatch({ control: form.control, name: "type" });
  const names = categories
    .filter((category) => category.type === type)
    .map((category) => category.name);
  if (entry?.type === type && !names.includes(entry.category)) names.push(entry.category);
  const busy = form.formState.isSubmitting;

  const submit = form.handleSubmit(async (values) => {
    form.clearErrors("root");
    try {
      const result = await saveEntry(values, entry?.id);
      if (!result.ok) {
        if ("field" in result)
          form.setError(result.field, { message: result.message }, { shouldFocus: true });
        else form.setError("root", { message: result.message });
        return;
      }
    } catch {
      form.setError("root", {
        message: "Could not save this entry. Refresh Entries to check whether it was saved.",
      });
      return;
    }

    if (!entry) {
      try {
        localStorage.setItem(storageKey(accountId, values.type), values.category);
      } catch {
        // The entry was saved even when browser storage is unavailable.
      }
    }
    toast.success(entry ? "Entry updated." : "Entry added.");
    onDone();
  });

  return (
    <Form {...form}>
      <form
        noValidate
        onSubmit={submit}
        className="px-5 py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
      >
        <fieldset disabled={busy} className="grid min-w-0 gap-4">
          <div className="grid grid-cols-2 gap-3">
            <FormField
              control={form.control}
              name="type"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Type</FormLabel>
                  <FormControl>
                    <select
                      {...field}
                      className={entrySelectClass}
                      onChange={(event) => {
                        const nextType = event.target.value === "EXPENSE" ? "EXPENSE" : "INCOME";
                        field.onChange(nextType);
                        form.setValue(
                          "category",
                          entry?.type === nextType
                            ? entry.category
                            : rememberedCategory(accountId, nextType, categories),
                        );
                        form.clearErrors("category");
                      }}
                    >
                      <option value="INCOME">Income</option>
                      <option value="EXPENSE">Expense</option>
                    </select>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="date"
              render={({ field }) => (
                <FormItem className="min-w-0">
                  <FormLabel>Date</FormLabel>
                  <FormControl>
                    <Input required type="date" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
          <FormField
            control={form.control}
            name="category"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Category</FormLabel>
                <FormControl>
                  <select {...field} required className={entrySelectClass}>
                    <option value="">Choose a category</option>
                    {names.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="amount"
            render={({ field: { onChange, ...field } }) => (
              <FormItem>
                <FormLabel>Amount ({currency})</FormLabel>
                <FormControl>
                  <AmountInput required placeholder="0.00" {...field} onValueChange={onChange} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          {type === "INCOME" && (
            <FormField
              control={form.control}
              name="taxable"
              render={({ field }) => (
                <FormItem className="flex items-center justify-between rounded-lg border bg-panel-raised px-3">
                  <FormLabel className="flex min-h-11 flex-1 items-center">
                    Taxable income
                  </FormLabel>
                  <FormControl>
                    <Switch
                      name={field.name}
                      ref={field.ref}
                      onBlur={field.onBlur}
                      checked={field.value}
                      onCheckedChange={field.onChange}
                    />
                  </FormControl>
                </FormItem>
              )}
            />
          )}
          <FormField
            control={form.control}
            name="note"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  Note <span className="font-normal text-muted-foreground">(optional)</span>
                </FormLabel>
                <FormControl>
                  <textarea
                    {...field}
                    value={field.value ?? ""}
                    rows={3}
                    className="w-full resize-y rounded-lg border border-input bg-panel-raised px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          {form.formState.errors.root?.message && (
            <p role="alert" className="text-sm text-destructive">
              {form.formState.errors.root.message}
            </p>
          )}
          <div className="flex justify-end gap-2 border-t pt-4">
            <Button type="button" variant="outline" onClick={onDone}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Saving…" : entry ? "Save changes" : "Add entry"}
            </Button>
          </div>
        </fieldset>
      </form>
    </Form>
  );
}
