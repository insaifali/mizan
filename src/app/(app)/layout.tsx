import { UserButton } from "@clerk/nextjs";
import { AppShell } from "@/components/app-shell";
import { getCurrentUser } from "@/server/user";

export default async function AppLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const user = await getCurrentUser();

  return (
    <AppShell
      accountName={user.name ?? user.email ?? "Your account"}
      accountMenu={<UserButton appearance={{ elements: { avatarBox: "size-11!" } }} />}
    >
      {children}
    </AppShell>
  );
}
