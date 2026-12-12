import Link from "next/link";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { requireMembership } from "@/server/auth";

export const metadata: Metadata = { title: "Business audit" };

const actions: Record<string, string> = {
  create: "Workspace created",
  update: "Organisation settings updated",
  invite: "Invitation created",
  accept: "Invitation accepted",
  revoke: "Invitation revoked",
  remove_member: "Member removed",
  role_change: "Member role changed",
  export_organisation: "Organisation data exported",
  request_organisation_deletion: "Organisation deletion requested",
  cancel_organisation_deletion: "Organisation deletion cancelled",
  export_report: "Report exported",
  upload_attachment: "Attachment uploaded",
  MARK_PAID: "Calendar payment marked paid",
  export_sscl: "SSCL schedule exported",
  record_wht_payment: "Supplier withholding payment recorded",
  record_wht_receipt: "Received withholding certificate recorded",
  record_wht_remittance: "Withholding remittance recorded",
  record_fixed_asset: "Fixed asset recorded",
  edit_fixed_asset: "Fixed asset updated",
  update_cit_basis: "Corporate tax profit source changed",
  save_cit_adjustment: "Corporate tax adjustment saved",
  record_cit_instalment: "Corporate tax instalment recorded",
  update_invite_email: "Invitation email settings updated",
  period_prepare: "Tax period sent for review",
  period_review: "Tax period reviewed",
  period_file: "Tax filing recorded",
  period_lock: "Tax period locked",
  period_reopen: "Tax period reopened",
  period_figures_changed: "Tax figures changed since review",
  export_period_snapshot: "Frozen tax figures exported",
  export_vat: "VAT schedule exported",
  create_sale: "Sales document created",
  edit_sale: "Sales document edited",
  post_sale: "Sales document posted",
  void_sale: "Sales document voided",
  create_purchase: "Purchase created",
  edit_purchase: "Purchase edited",
  post_purchase: "Purchase posted",
  void_purchase: "Purchase voided",
  create_expense: "Expense created",
  edit_expense: "Expense edited",
  post_expense: "Expense posted",
  void_expense: "Expense voided",
};

const timestamp = new Intl.DateTimeFormat("en-LK", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Colombo",
});

const isoDate = z.iso.date();
const pageSize = 40;
const inputClass = "min-h-11 rounded-lg border bg-panel-raised px-2 text-sm";
const actionCodes = Object.keys(actions);
const readFilter = (value: unknown) =>
  typeof value === "string" && /^[a-zA-Z_]{1,64}$/.test(value) ? value : undefined;

export default async function AuditPage({ params, searchParams }: PageProps<"/b/[orgSlug]/audit">) {
  const { orgSlug } = await params;
  const { organisationId } = await requireMembership(orgSlug);
  const query = await searchParams;
  const action = readFilter(query.action);
  const entityType = readFilter(query.entityType);
  const from = isoDate.safeParse(query.from).data;
  const to = isoDate.safeParse(query.to).data;
  const invalidRange = Boolean(from && to && from > to);
  const page =
    typeof query.page === "string" && /^\d{1,4}$/.test(query.page)
      ? Math.max(1, Number(query.page))
      : 1;
  const base = `/b/${orgSlug}/audit`;
  const dateStart = (date: string) => new Date(`${date}T00:00:00+05:30`);
  const [types, rows] = await Promise.all([
    prisma.auditLog.groupBy({
      by: ["entityType"],
      where: { organisationId },
      orderBy: { entityType: "asc" },
    }),
    invalidRange
      ? []
      : prisma.auditLog.findMany({
          where: {
            organisationId,
            action,
            entityType,
            createdAt: {
              gte: from ? dateStart(from) : undefined,
              lt: to ? new Date(dateStart(to).getTime() + 86_400_000) : undefined,
            },
          },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          skip: (page - 1) * pageSize,
          take: pageSize + 1,
          select: { id: true, action: true, entityType: true, createdAt: true },
        }),
  ]);
  function pageLink(number: number) {
    const next = new URLSearchParams({ page: String(number) });
    for (const [key, value] of Object.entries({ action, entityType, from, to })) {
      if (value) next.set(key, value);
    }
    return `${base}?${next}`;
  }
  function actionLabel(code: string) {
    return Object.hasOwn(actions, code) ? actions[code] : "Workspace activity";
  }
  return (
    <div className="space-y-4 pt-5 sm:px-2">
      <h1 className="text-4xl font-medium tracking-tight">Audit</h1>
      <form action={base} className="panel flex flex-wrap items-end gap-3 p-4">
        <label className="grid min-w-0 gap-1 text-sm">
          Action
          <select name="action" defaultValue={action ?? ""} className={inputClass}>
            <option value="">All actions</option>
            {actionCodes.map((code) => (
              <option key={code} value={code}>
                {code === "create" ? "Created" : code === "update" ? "Updated" : actionLabel(code)}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          Record type
          <select name="entityType" defaultValue={entityType ?? ""} className={inputClass}>
            <option value="">All record types</option>
            {types.map((row) => (
              <option key={row.entityType} value={row.entityType}>
                {row.entityType.replace(/([a-z])([A-Z])/g, "$1 $2")}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          From
          <input name="from" type="date" defaultValue={from} className={inputClass} />
        </label>
        <label className="grid gap-1 text-sm">
          To
          <input name="to" type="date" defaultValue={to} className={inputClass} />
        </label>
        <Button type="submit">Apply filters</Button>
        <Button asChild variant="ghost">
          <Link href={base}>Clear filters</Link>
        </Button>
      </form>
      <section className="panel p-5">
        <h2 className="text-lg font-medium">Activity</h2>
        {invalidRange ? (
          <p role="alert" className="mt-2">
            Choose a To date on or after the From date.
          </p>
        ) : rows.length ? (
          <ul className="mt-3 divide-y">
            {rows.slice(0, pageSize).map((row) => (
              <li key={row.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
                <span>
                  {row.entityType === "Party" && ["create", "update"].includes(row.action)
                    ? row.action === "create"
                      ? "Contact created"
                      : "Contact updated"
                    : actionLabel(row.action)}
                </span>
                <time className="text-muted-foreground" dateTime={row.createdAt.toISOString()}>
                  {timestamp.format(row.createdAt)}
                </time>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">No activity matches these filters.</p>
        )}
        {!invalidRange && (page > 1 || rows.length > pageSize) && (
          <nav className="mt-3 flex flex-wrap items-center gap-3" aria-label="Audit pages">
            {page > 1 && (
              <Button variant="outline" asChild>
                <Link href={pageLink(page - 1)}>Previous page</Link>
              </Button>
            )}
            <span className="text-sm text-muted-foreground">Page {page}</span>
            {rows.length > pageSize && page < 9999 && (
              <Button variant="outline" asChild>
                <Link href={pageLink(page + 1)}>Next page</Link>
              </Button>
            )}
          </nav>
        )}
      </section>
    </div>
  );
}
