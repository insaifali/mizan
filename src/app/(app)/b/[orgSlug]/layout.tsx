import Link from "next/link";
import { UserButton } from "@clerk/nextjs";
import { House } from "lucide-react";
import { AuthProvider } from "@/components/auth-provider";
import { ThemeToggle } from "@/components/theme-toggle";
import { WorkspaceSwitcher } from "@/components/workspaces/workspace-switcher";
import { businessDashboard } from "@/lib/business/workspaces";
import { getWorkspaceMemberships, requireMembership, requireUser } from "@/server/auth";

export default async function BusinessLayout({ children, params }: LayoutProps<"/b/[orgSlug]">) {
  const { orgSlug } = await params;
  const { organisation, role } = await requireMembership(orgSlug);
  const [user, memberships] = await Promise.all([requireUser(), getWorkspaceMemberships()]);
  const switcher = { hasPersonal: user.hasPersonal, memberships, activeSlug: organisation.slug };

  return (
    <AuthProvider>
      <div className="app-frame mx-auto grid min-h-dvh max-w-[1600px] items-start gap-3 p-3 sm:m-3 sm:min-h-[calc(100dvh-1.5rem)] sm:grid-cols-[68px_minmax(0,1fr)] lg:grid-cols-[232px_minmax(0,1fr)] 2xl:mx-auto">
        <aside className="panel sticky top-3 hidden h-[calc(100dvh-3rem)] flex-col gap-3 overflow-y-auto p-2 sm:flex">
          <div className="@container">
            <WorkspaceSwitcher {...switcher} />
          </div>
          <nav aria-label="Business navigation">
            <Link
              href={businessDashboard(organisation.slug)}
              aria-current="page"
              aria-label="Business dashboard"
              className="flex min-h-11 items-center justify-center gap-3 rounded-full bg-primary px-3 text-sm font-medium text-primary-foreground lg:justify-start"
            >
              <House size={18} strokeWidth={1.75} />
              <span className="hidden lg:inline">Dashboard</span>
            </Link>
          </nav>
          <p className="mt-auto hidden px-3 pb-2 text-sm text-muted-foreground lg:block">
            Role <span className="ml-1 text-foreground capitalize">{role.toLowerCase()}</span>
          </p>
        </aside>
        <div className="min-w-0">
          <header className="panel sticky top-3 z-30 flex min-h-16 items-center gap-2 px-2 sm:px-3">
            <div className="sm:hidden">
              <WorkspaceSwitcher {...switcher} iconOnly />
            </div>
            <span className="truncate font-medium">{organisation.legalName}</span>
            <div className="ml-auto flex shrink-0 items-center gap-2">
              <ThemeToggle />
              <UserButton appearance={{ elements: { avatarBox: "size-11!" } }} />
            </div>
          </header>
          <main>{children}</main>
        </div>
      </div>
    </AuthProvider>
  );
}
