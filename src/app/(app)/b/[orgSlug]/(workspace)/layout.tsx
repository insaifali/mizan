import { UserButton } from "@clerk/nextjs";
import { AuthProvider } from "@/components/auth-provider";
import { WorkspaceSwitcher } from "@/components/workspaces/workspace-switcher";
import { BusinessShell } from "@/components/business/shell";
import { getWorkspaceMemberships, requireMembership, requireUser } from "@/server/auth";

export default async function BusinessLayout({ children, params }: LayoutProps<"/b/[orgSlug]">) {
  const { orgSlug } = await params;
  const { organisation, role } = await requireMembership(orgSlug);
  const [user, memberships] = await Promise.all([requireUser(), getWorkspaceMemberships()]);
  const switcher = { hasPersonal: user.hasPersonal, memberships, activeSlug: organisation.slug };

  return (
    <AuthProvider>
      <BusinessShell
        slug={organisation.slug}
        name={organisation.legalName}
        role={role}
        workspaceSwitcher={<WorkspaceSwitcher {...switcher} />}
        mobileWorkspaceSwitcher={<WorkspaceSwitcher {...switcher} iconOnly />}
        accountMenu={<UserButton appearance={{ elements: { avatarBox: "size-11!" } }} />}
      >
        {children}
      </BusinessShell>
    </AuthProvider>
  );
}
