import { UserButton } from "@clerk/nextjs";
import { AuthProvider } from "@/components/auth-provider";
import { ThemeToggle } from "@/components/theme-toggle";
import { WorkspaceSwitcher } from "@/components/workspaces/workspace-switcher";
import { BusinessNavigation } from "@/components/business/navigation";
import { getWorkspaceMemberships, requireMembership, requireUser } from "@/server/auth";

export default async function BusinessLayout({ children, params }: LayoutProps<"/b/[orgSlug]">) {
  const { orgSlug } = await params;
  const { organisation, role } = await requireMembership(orgSlug);
  const [user, memberships] = await Promise.all([requireUser(), getWorkspaceMemberships()]);
  const switcher = { hasPersonal: user.hasPersonal, memberships, activeSlug: organisation.slug };

  return (
    <AuthProvider>
      <div className="app-frame mx-auto grid min-h-dvh max-w-[1600px] items-start gap-3 p-3 sm:m-3 sm:min-h-[calc(100dvh-1.5rem)] sm:grid-cols-[68px_minmax(0,1fr)] lg:grid-cols-[232px_minmax(0,1fr)] 2xl:mx-auto">
        <a
          href="#business-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-lg focus:bg-primary focus:p-3 focus:text-primary-foreground"
        >
          Skip to main content
        </a>
        <aside
          data-report-chrome
          className="panel sticky top-3 hidden h-[calc(100dvh-3rem)] flex-col gap-3 overflow-y-auto p-2 sm:flex"
        >
          <div className="@container">
            <WorkspaceSwitcher {...switcher} />
          </div>
          <BusinessNavigation slug={organisation.slug} />
          <p className="mt-auto hidden px-3 pb-2 text-sm text-muted-foreground lg:block">
            Role <span className="ml-1 text-foreground capitalize">{role.toLowerCase()}</span>
          </p>
        </aside>
        <div className="min-w-0">
          <header
            data-report-chrome
            className="panel sticky top-3 z-30 flex min-h-16 items-center gap-2 px-2 sm:px-3"
          >
            <div className="sm:hidden">
              <WorkspaceSwitcher {...switcher} iconOnly />
            </div>
            <div className="sm:hidden">
              <BusinessNavigation slug={organisation.slug} mobile />
            </div>
            <span className="truncate font-medium">{organisation.legalName}</span>
            <div className="ml-auto flex shrink-0 items-center gap-2">
              <ThemeToggle />
              <UserButton appearance={{ elements: { avatarBox: "size-11!" } }} />
            </div>
          </header>
          <main id="business-content" tabIndex={-1} className="scroll-mt-24">
            {children}
          </main>
        </div>
      </div>
    </AuthProvider>
  );
}
