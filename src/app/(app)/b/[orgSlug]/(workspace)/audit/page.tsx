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

export default async function AuditPage({ params }: PageProps<"/b/[orgSlug]/audit">) {
  const { orgSlug } = await params;
  const { organisationId } = await requireMembership(orgSlug);
  const rows = await prisma.auditLog.findMany({
    where: { organisationId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 40,
    select: { id: true, action: true, entityType: true, createdAt: true },
  });
  return (
    <div className="space-y-4 pt-5 sm:px-2">
      <h1 className="text-4xl font-medium tracking-tight">Audit</h1>
      <section className="panel p-5">
        <h2 className="text-lg font-medium">Recent activity</h2>
        {rows.length ? (
          <ul className="mt-3 divide-y">
            {rows.map((row) => (
              <li key={row.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
                <span>
                  {row.entityType === "Party"
                    ? row.action === "create"
                      ? "Contact created"
                      : "Contact updated"
                    : (actions[row.action] ?? "Workspace activity")}
                </span>
                <time className="text-muted-foreground" dateTime={row.createdAt.toISOString()}>
                  {timestamp.format(row.createdAt)}
                </time>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">No activity recorded yet.</p>
        )}
      </section>
    </div>
  );
}
