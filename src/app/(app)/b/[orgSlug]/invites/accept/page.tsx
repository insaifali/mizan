import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AuthProvider } from "@/components/auth-provider";
import { JoinInvitation } from "@/components/business/join-invitation";
import { organisationSlug } from "@/lib/business/workspaces";

export const metadata: Metadata = {
  title: "Business invitation",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

export default async function AcceptInvitePage({
  params,
  searchParams,
}: PageProps<"/b/[orgSlug]/invites/accept">) {
  const { orgSlug } = await params;
  if (!organisationSlug.safeParse(orgSlug).success) notFound();
  const { mode } = await searchParams;
  return (
    <AuthProvider>
      <main className="mx-auto max-w-lg p-4 sm:pt-10">
        <JoinInvitation slug={orgSlug} signIn={mode === "sign-in"} />
      </main>
    </AuthProvider>
  );
}
