import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { ChevronLeft, ChevronRight, List, Search } from "lucide-react";
import { AddEntryButton } from "@/components/entries/entry-buttons";
import { entrySelectClass } from "@/components/entries/entry-inputs";
import { EntriesTable } from "@/components/entries/entries-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { entryFiltersSchema, type EntryFilters } from "@/lib/entries";
import { getEntries, getEntryCategories } from "@/server/transaction-queries";
import { getCurrentUser } from "@/server/user";

export const metadata: Metadata = { title: "Entries" };

function pageHref(filters: EntryFilters, page: number) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...filters, page })) {
    if (value && !(key === "page" && value === 1)) query.set(key, String(value));
  }
  const suffix = query.toString();
  return suffix ? `/entries?${suffix}` : "/entries";
}

export default async function EntriesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const filters = entryFiltersSchema.parse(await searchParams);
  const invalidRange = !!(filters.from && filters.to && filters.from > filters.to);
  const filtered = !!(
    filters.from ||
    filters.to ||
    filters.type ||
    filters.category ||
    filters.search
  );
  const [user, categories, result] = await Promise.all([
    getCurrentUser(),
    getEntryCategories(),
    invalidRange ? null : getEntries(filters),
  ]);
  const categoryNames = [...new Set(categories.map((category) => category.name))];
  if (filters.category && !categoryNames.includes(filters.category))
    categoryNames.push(filters.category);

  return (
    <div className="space-y-3 pt-5 sm:px-1 lg:px-2">
      <header className="flex flex-wrap items-end justify-between gap-3 pb-2">
        <div>
          <h1 className="text-4xl leading-tight font-medium tracking-tight">Entries</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Record and review your daily income and expenses.
          </p>
        </div>
        <AddEntryButton />
      </header>

      <section className="panel p-4 sm:p-5" aria-label="Entry filters">
        <Form
          key={pageHref(filters, 1)}
          action="/entries"
          className="grid grid-cols-2 items-end gap-3 lg:grid-cols-6"
        >
          <div className="col-span-2 grid gap-2">
            <Label htmlFor="entry-search">Search</Label>
            <div className="relative">
              <Search
                aria-hidden="true"
                size={18}
                strokeWidth={1.75}
                className="pointer-events-none absolute top-3 left-3 text-muted-foreground"
              />
              <Input
                id="entry-search"
                type="search"
                name="search"
                maxLength={200}
                defaultValue={filters.search}
                placeholder="Category or note"
                className="pl-9"
              />
            </div>
          </div>
          <div className="grid min-w-0 gap-2">
            <Label htmlFor="entry-from">From</Label>
            <Input id="entry-from" type="date" name="from" defaultValue={filters.from} />
          </div>
          <div className="grid min-w-0 gap-2">
            <Label htmlFor="entry-to">To</Label>
            <Input id="entry-to" type="date" name="to" defaultValue={filters.to} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="entry-type">Type</Label>
            <select
              id="entry-type"
              name="type"
              defaultValue={filters.type ?? ""}
              className={entrySelectClass}
            >
              <option value="">All types</option>
              <option value="INCOME">Income</option>
              <option value="EXPENSE">Expense</option>
            </select>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="entry-category">Category</Label>
            <select
              id="entry-category"
              name="category"
              defaultValue={filters.category ?? ""}
              className={entrySelectClass}
            >
              <option value="">All categories</option>
              {categoryNames.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          <div className="col-span-2 flex flex-wrap gap-2 lg:col-span-6">
            <Button type="submit" variant="outline">
              Apply filters
            </Button>
            {filtered && (
              <Button asChild variant="ghost">
                <Link href="/entries">Clear filters</Link>
              </Button>
            )}
          </div>
        </Form>
      </section>

      {invalidRange ? (
        <p role="alert" className="panel p-5 text-sm text-danger">
          Choose an end date on or after the start date.
        </p>
      ) : (
        result && (
          <section className="panel min-w-0 overflow-hidden" aria-labelledby="entries-heading">
            <header className="flex items-center justify-between px-4 py-4 sm:px-5">
              <h2 id="entries-heading" className="text-lg font-medium">
                Transaction history
              </h2>
              <p className="text-sm text-muted-foreground">
                {result.total} {result.total === 1 ? "entry" : "entries"}
              </p>
            </header>
            {result.entries.length > 0 ? (
              <EntriesTable
                entries={result.entries}
                currency={user.currency}
                locale={user.locale}
              />
            ) : (
              <div className="grid justify-items-center gap-3 border-t px-5 py-10 text-center">
                <List size={24} strokeWidth={1.75} className="text-gold" aria-hidden="true" />
                <p className="font-medium">
                  {filtered ? "No entries match these filters" : "No entries yet"}
                </p>
                <p className="text-sm text-muted-foreground">
                  {filtered
                    ? "Clear the filters to see all your entries."
                    : "Add your first income or expense to get started."}
                </p>
                {filtered ? (
                  <Button asChild variant="outline">
                    <Link href="/entries">Clear filters</Link>
                  </Button>
                ) : (
                  <AddEntryButton />
                )}
              </div>
            )}
            {result.pages > 1 && (
              <nav
                aria-label="Entry pages"
                className="flex flex-wrap items-center justify-between gap-x-2 border-t px-3 py-2 text-sm"
              >
                {result.page > 1 ? (
                  <Button variant="outline" asChild>
                    <Link href={pageHref(filters, result.page - 1)}>
                      <ChevronLeft /> Previous
                    </Link>
                  </Button>
                ) : (
                  <Button variant="outline" disabled>
                    <ChevronLeft /> Previous
                  </Button>
                )}
                <span className="text-muted-foreground">
                  Page {result.page} of {result.pages}
                </span>
                {result.page < result.pages ? (
                  <Button variant="outline" asChild>
                    <Link href={pageHref(filters, result.page + 1)}>
                      Next <ChevronRight />
                    </Link>
                  </Button>
                ) : (
                  <Button variant="outline" disabled>
                    Next <ChevronRight />
                  </Button>
                )}
              </nav>
            )}
          </section>
        )
      )}
    </div>
  );
}
