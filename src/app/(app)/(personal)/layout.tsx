import { UserButton } from "@clerk/nextjs";
import { AuthProvider } from "@/components/auth-provider";
import { AppShell } from "@/components/app-shell";
import { EntrySheetProvider } from "@/components/entries/entry-sheet-provider";
import { WorkspaceSwitcher } from "@/components/workspaces/workspace-switcher";
import { getWorkspaceMemberships } from "@/server/auth";
import { getEntryCategories } from "@/server/transaction-queries";
import { getCurrentUser } from "@/server/user";

export default async function AppLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const [user, categories] = await Promise.all([getCurrentUser(), getEntryCategories()]);
  const memberships = await getWorkspaceMemberships();

  return (
    <AuthProvider>
      <EntrySheetProvider accountId={user.id} categories={categories} currency={user.currency}>
        <AppShell
          workspaceSwitcher={<WorkspaceSwitcher hasPersonal memberships={memberships} />}
          mobileWorkspaceSwitcher={
            <WorkspaceSwitcher hasPersonal memberships={memberships} iconOnly />
          }
          accountName={user.name ?? user.email ?? "Your account"}
          accountMenu={<UserButton appearance={{ elements: { avatarBox: "size-11!" } }} />}
        >
          {children}
        </AppShell>
      </EntrySheetProvider>
    </AuthProvider>
  );
}
