import type { Metadata } from "next";
import Link from "next/link";
import { auth } from "@clerk/nextjs/server";
import { notFound } from "next/navigation";
import { AcceptInviteForm } from "@/components/business/forms";
import { Button } from "@/components/ui/button";
import { organisationSlug } from "@/lib/business/workspaces";

export const metadata: Metadata = {
  title: "Business invitation",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

export default async function AcceptInvitePage({
  params,
}: PageProps<"/b/[orgSlug]/invites/accept">) {
  const { orgSlug } = await params;
  if (!organisationSlug.safeParse(orgSlug).success) notFound();
  const { userId } = await auth();
  return (
    <main className="mx-auto max-w-lg p-4 sm:pt-10">
      <section className="panel space-y-4 p-5 sm:p-6">
        <h1 className="text-3xl font-medium tracking-tight">Business invitation</h1>
        <p className="text-sm text-muted-foreground">
          Accept using the verified email address that received the invitation.
        </p>
        {userId ? (
          <AcceptInviteForm slug={orgSlug} />
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Sign in or create an account, then reopen the original invitation link.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button asChild>
                <Link href="/sign-in">Sign in</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/sign-up">Create account</Link>
              </Button>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
