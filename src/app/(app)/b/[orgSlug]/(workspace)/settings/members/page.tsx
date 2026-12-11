import type { Metadata } from "next";
import Link from "next/link";
import { InviteMemberForm, MemberActions, RevokeInvite } from "@/components/business/forms";
import { Button } from "@/components/ui/button";
import { roles } from "@/lib/business/team";
import { prisma } from "@/lib/db";
import { requireMembership } from "@/server/auth";

export const metadata: Metadata = { title: "Business members" };
const date = new Intl.DateTimeFormat("en-LK", { dateStyle: "medium", timeZone: "Asia/Colombo" });

export default async function BusinessMembers({
  params,
}: PageProps<"/b/[orgSlug]/settings/members">) {
  const { orgSlug } = await params;
  const { organisationId, role } = await requireMembership(orgSlug);
  const owner = role === "OWNER";
  const [members, invitations] = await Promise.all([
    prisma.membership.findMany({
      where: { organisationId },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { id: true, role: true, user: { select: { name: true, email: owner } } },
    }),
    owner
      ? prisma.invitation.findMany({
          where: { organisationId, acceptedAt: null, expiresAt: { gt: new Date() } },
          orderBy: { expiresAt: "desc" },
          select: { id: true, role: true, email: true, expiresAt: true },
        })
      : [],
  ]);
  const owners = members.filter((member) => member.role === "OWNER").length;
  return (
    <div className="max-w-4xl space-y-4 pt-5 sm:px-2">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-4xl font-medium tracking-tight">Members</h1>
        <Button asChild variant="outline">
          <Link href={`/b/${orgSlug}/settings`}>Organisation profile</Link>
        </Button>
      </header>
      <section className="panel p-5">
        <h2 className="text-xl font-medium">Workspace members</h2>
        <ul className="mt-3 divide-y">
          {members.map((member) => (
            <li key={member.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="font-medium wrap-anywhere">
                  {member.user.name ?? member.user.email ?? "Workspace member"}
                </p>
                {member.user.name && member.user.email && (
                  <p className="text-sm wrap-anywhere text-muted-foreground">{member.user.email}</p>
                )}
                <p className="text-sm text-muted-foreground">{roles[member.role]}</p>
              </div>
              {owner && (
                <MemberActions
                  slug={orgSlug}
                  id={member.id}
                  role={member.role}
                  canChange={member.role !== "OWNER" || owners > 1}
                />
              )}
            </li>
          ))}
        </ul>
      </section>
      {owner && (
        <>
          <InviteMemberForm slug={orgSlug} />
          <section className="panel p-5">
            <h2 className="text-xl font-medium">Pending invitations</h2>
            {invitations.length ? (
              <ul className="mt-3 divide-y">
                {invitations.map((invite) => (
                  <li
                    key={invite.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0">
                      <p className="wrap-anywhere">{invite.email}</p>
                      <p className="text-sm text-muted-foreground">
                        {roles[invite.role]} · Expires {date.format(invite.expiresAt)}
                      </p>
                    </div>
                    <RevokeInvite slug={orgSlug} id={invite.id} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">No active invitations.</p>
            )}
          </section>
        </>
      )}
    </div>
  );
}
