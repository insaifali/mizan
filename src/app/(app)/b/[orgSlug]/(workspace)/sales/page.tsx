import type { Metadata } from "next";
import Link from "next/link";
import { SalesRegister } from "@/components/business/sales-register";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DOCUMENT_WRITERS } from "@/lib/business/sales";
import { prisma } from "@/lib/db";
import { requireMembership } from "@/server/auth";

export const metadata: Metadata = { title: "Business sales" };
const statuses = ["DRAFT", "POSTED", "VOID"] as const;
const pageSize = 25;

export default async function SalesPage({ params, searchParams }: PageProps<"/b/[orgSlug]/sales">) {
  const [{ orgSlug }, query] = await Promise.all([params, searchParams]);
  const { organisationId, role } = await requireMembership(orgSlug);
  const canEdit = DOCUMENT_WRITERS.some((writer) => writer === role);
  const status = statuses.find((value) => value === query.status);
  const search = typeof query.q === "string" ? query.q.trim().slice(0, 150) : "";
  const page =
    typeof query.page === "string" && /^[1-9]\d{0,3}$/.test(query.page) ? Number(query.page) : 1;
  const [organisation, invoices, customers] = await Promise.all([
    prisma.organisation.findUniqueOrThrow({
      where: { id: organisationId },
      select: { currency: true, countryCode: true },
    }),
    prisma.salesInvoice.findMany({
      where: {
        organisationId,
        status,
        ...(search
          ? {
              OR: [
                { number: { contains: search, mode: "insensitive" } },
                { party: { name: { contains: search, mode: "insensitive" } } },
              ],
            }
          : {}),
      },
      orderBy: [{ issueDate: "desc" }, { createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize + 1,
      select: {
        id: true,
        number: true,
        issueDate: true,
        updatedAt: true,
        netTotal: true,
        vatTotal: true,
        grossTotal: true,
        isCreditNote: true,
        pricesIncludeVat: true,
        status: true,
        voidReason: true,
        party: { select: { id: true, name: true } },
        originalInvoice: { select: { id: true, number: true } },
        lines: {
          where: { organisationId },
          orderBy: [{ position: "asc" }, { id: "asc" }],
          select: {
            description: true,
            quantity: true,
            unitPrice: true,
            net: true,
            vat: true,
            vatTreatment: true,
            ssclActivity: true,
            ruleSetIds: true,
          },
        },
      },
    }),
    canEdit
      ? prisma.party.findMany({
          where: { organisationId, isCustomer: true },
          orderBy: [{ name: "asc" }, { id: "asc" }],
          select: { id: true, name: true },
        })
      : [],
  ]);

  const visible = invoices.slice(0, pageSize);
  const ruleIds = [
    ...new Set(visible.flatMap((row) => row.lines.flatMap((line) => line.ruleSetIds))),
  ];
  const rules = ruleIds.length
    ? await prisma.taxRuleSet.findMany({
        where: {
          id: { in: ruleIds },
          countryCode: organisation.countryCode,
          taxType: "VAT",
          OR: [{ organisationId }, { organisationId: null }],
        },
        select: { id: true, code: true, version: true, sourceUrl: true },
      })
    : [];
  const sources = new Map(rules.map((rule) => [rule.id, rule]));
  const rows = visible.map((row) => ({
    ...row,
    issueDate: row.issueDate.toISOString().slice(0, 10),
    updatedAt: row.updatedAt.toISOString(),
    netTotal: row.netTotal.toFixed(2),
    vatTotal: row.vatTotal.toFixed(2),
    grossTotal: row.grossTotal.toFixed(2),
    sources: [...new Set(row.lines.flatMap((line) => line.ruleSetIds))].flatMap((id) => {
      const rule = sources.get(id);
      return rule?.sourceUrl && /^https:\/\//i.test(rule.sourceUrl)
        ? [{ id: rule.id, label: `${rule.code} v${rule.version}`, href: rule.sourceUrl }]
        : [];
    }),
    lines: row.lines.map((line) => ({
      description: line.description,
      vatTreatment: line.vatTreatment,
      ssclActivity: line.ssclActivity,
      quantity: line.quantity.toString(),
      unitPrice: line.unitPrice.toFixed(2),
      net: line.net.toFixed(2),
      vat: line.vat.toFixed(2),
    })),
  }));
  function pageLink(next: number) {
    const qs = new URLSearchParams({ page: String(next) });
    if (search) qs.set("q", search);
    if (status) qs.set("status", status);
    return `/b/${orgSlug}/sales?${qs}`;
  }
  return (
    <div className="flex flex-col gap-4 pt-5 sm:px-2">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-4xl font-medium tracking-tight">Sales</h1>
        <Button asChild variant="outline">
          <Link href={`/b/${orgSlug}/customers`}>Customers</Link>
        </Button>
      </header>
      <form action={`/b/${orgSlug}/sales`} className="flex flex-wrap gap-2">
        <Input
          name="q"
          defaultValue={search}
          type="search"
          maxLength={150}
          aria-label="Search sales"
          placeholder="Invoice number or customer"
          className="min-w-0 flex-1 sm:max-w-72"
        />
        <select
          name="status"
          aria-label="Filter by status"
          defaultValue={status ?? ""}
          className="min-h-11 rounded-lg border bg-panel-raised px-2 text-sm"
        >
          <option value="">All statuses</option>
          <option value="DRAFT">Draft</option>
          <option value="POSTED">Posted</option>
          <option value="VOID">Void</option>
        </select>
        <Button type="submit" variant="outline">
          Apply filters
        </Button>
      </form>
      <SalesRegister
        slug={orgSlug}
        rows={rows}
        customers={customers}
        currency={organisation.currency}
        today={new Date().toISOString().slice(0, 10)}
        canEdit={canEdit}
      />
      {(page > 1 || invoices.length > pageSize) && (
        <nav aria-label="Sales pages" className="flex flex-wrap gap-2">
          {page > 1 && (
            <Button asChild variant="outline">
              <Link href={pageLink(page - 1)}>Previous</Link>
            </Button>
          )}
          {invoices.length > pageSize && (
            <Button asChild variant="outline">
              <Link href={pageLink(page + 1)}>Next</Link>
            </Button>
          )}
        </nav>
      )}
      <p className="text-sm text-muted-foreground">
        Confirm the tax point and treatment before filing. Only posted documents contribute to tax
        totals.
      </p>
    </div>
  );
}
