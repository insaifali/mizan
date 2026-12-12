import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DOCUMENT_WRITERS } from "@/lib/business/sales";
import { prisma } from "@/lib/db";
import { requireMembership } from "@/server/auth";
import { SpendingRegister, type Purchase, type Expense } from "./spending-register";

const statuses = ["DRAFT", "POSTED", "VOID"] as const;
const size = 25;
const day = (date: Date) => date.toISOString().slice(0, 10);
const localDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Colombo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export async function SpendingPage({
  slug,
  kind,
  query,
}: {
  slug: string;
  kind: "purchases" | "expenses";
  query: Record<string, string | string[] | undefined>;
}) {
  const { organisationId, role } = await requireMembership(slug);
  const canEdit = DOCUMENT_WRITERS.some((writer) => writer === role);
  const search = typeof query.q === "string" ? query.q.trim().slice(0, 150) : "";
  const status = statuses.find((item) => item === query.status);
  const page =
    typeof query.page === "string" && /^[1-9]\d{0,3}$/.test(query.page) ? Number(query.page) : 1;
  const pagination = { skip: (page - 1) * size, take: size + 1 };
  const where = { organisationId, status };
  const isPurchase = kind === "purchases";
  const base = `/b/${slug}/${kind}`;
  const [org, records, suppliers] = await Promise.all([
    prisma.organisation.findUniqueOrThrow({
      where: { id: organisationId },
      select: { currency: true },
    }),
    isPurchase
      ? prisma.purchaseInvoice
          .findMany({
            ...pagination,
            where: {
              ...where,
              ...(search
                ? {
                    OR: [
                      { supplierInvoiceNo: { contains: search, mode: "insensitive" } },
                      { party: { name: { contains: search, mode: "insensitive" } } },
                    ],
                  }
                : {}),
            },
            orderBy: [{ invoiceDate: "desc" }, { id: "desc" }],
            select: {
              id: true,
              invoiceDate: true,
              status: true,
              updatedAt: true,
              voidReason: true,
              party: { select: { id: true, name: true } },
              supplierInvoiceNo: true,
              isImport: true,
              customsDeclDate: true,
              isDebitNote: true,
              originalInvoice: { select: { id: true, supplierInvoiceNo: true } },
              netTotal: true,
              vatTotal: true,
              grossTotal: true,
              lines: {
                where: { organisationId },
                orderBy: [{ position: "asc" }, { id: "asc" }],
                select: {
                  description: true,
                  net: true,
                  vat: true,
                  isCapitalAsset: true,
                  inputVatStatus: true,
                  deductibility: true,
                  deductiblePct: true,
                },
              },
            },
          })
          .then((rows) =>
            rows.map((row): Purchase => ({
              id: row.id,
              kind: "purchases",
              number: row.supplierInvoiceNo,
              date: day(row.invoiceDate),
              status: row.status,
              updatedAt: row.updatedAt.toISOString(),
              voidReason: row.voidReason,
              party: row.party,
              isImport: row.isImport,
              isDebitNote: row.isDebitNote,
              customsDeclDate: row.customsDeclDate ? day(row.customsDeclDate) : null,
              original: row.originalInvoice
                ? { id: row.originalInvoice.id, number: row.originalInvoice.supplierInvoiceNo }
                : null,
              net: row.netTotal.toFixed(2),
              vat: row.vatTotal.toFixed(2),
              gross: row.grossTotal.toFixed(2),
              lines: row.lines.map((line) => ({
                ...line,
                net: line.net.toFixed(2),
                vat: line.vat.toFixed(2),
                deductiblePct: line.deductiblePct?.toString() ?? null,
              })),
            })),
          )
      : prisma.expense
          .findMany({
            ...pagination,
            where: {
              ...where,
              ...(search ? { category: { contains: search, mode: "insensitive" } } : {}),
            },
            orderBy: [{ date: "desc" }, { id: "desc" }],
            select: {
              id: true,
              date: true,
              category: true,
              description: true,
              amount: true,
              deductibility: true,
              deductiblePct: true,
              status: true,
              voidReason: true,
              updatedAt: true,
            },
          })
          .then((rows): Expense[] =>
            rows.map((row) => ({
              ...row,
              kind: "expenses",
              date: day(row.date),
              amount: row.amount.toFixed(2),
              updatedAt: row.updatedAt.toISOString(),
              deductiblePct: row.deductiblePct?.toString() ?? null,
            })),
          ),
    isPurchase && canEdit
      ? prisma.party.findMany({
          where: { organisationId, isSupplier: true },
          orderBy: [{ name: "asc" }, { id: "asc" }],
          select: { id: true, name: true },
        })
      : [],
  ]);
  function link(next: number) {
    const params = new URLSearchParams({ page: String(next) });
    if (search) params.set("q", search);
    if (status) params.set("status", status);
    return `${base}?${params}`;
  }
  return (
    <div className="flex flex-col gap-4 pt-5 sm:px-2">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-4xl font-medium tracking-tight">
          {isPurchase ? "Purchases" : "Expenses"}
        </h1>
        {isPurchase && (
          <Button asChild variant="outline">
            <Link href={`/b/${slug}/suppliers`}>Suppliers</Link>
          </Button>
        )}
      </header>
      <form action={base} className="flex flex-wrap gap-2">
        <Input
          name="q"
          type="search"
          aria-label={`Search ${kind}`}
          className="min-w-0 flex-1 sm:max-w-72"
          defaultValue={search}
          maxLength={150}
          placeholder={isPurchase ? "Number or supplier" : "Category"}
        />
        <select
          name="status"
          defaultValue={status ?? ""}
          aria-label="Filter by status"
          className="min-h-11 rounded-lg border bg-panel-raised px-2 text-sm"
        >
          <option value="">All statuses</option>
          <option value="DRAFT">Draft</option>
          <option value="POSTED">Posted</option>
          <option value="VOID">Void</option>
        </select>
        <Button variant="outline">Apply filters</Button>
      </form>
      <SpendingRegister
        slug={slug}
        kind={kind}
        rows={records.slice(0, size)}
        suppliers={suppliers}
        currency={org.currency}
        today={localDay.format(new Date())}
        canEdit={canEdit}
      />
      {(page > 1 || records.length > size) && (
        <nav aria-label={`${kind} pages`} className="flex gap-2">
          {page > 1 && (
            <Button asChild variant="outline">
              <Link href={link(page - 1)}>Previous</Link>
            </Button>
          )}
          {records.length > size && (
            <Button asChild variant="outline">
              <Link href={link(page + 1)}>Next</Link>
            </Button>
          )}
        </nav>
      )}
    </div>
  );
}
