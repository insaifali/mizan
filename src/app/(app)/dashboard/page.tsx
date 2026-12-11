import { UserButton } from "@clerk/nextjs";
import type { Metadata } from "next";
import { getCurrentUser } from "@/server/user";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const user = await getCurrentUser();

  return (
    <main className="app-frame min-h-dvh p-4 sm:m-3 sm:min-h-[calc(100dvh-1.5rem)] sm:p-6">
      <header className="panel mx-auto flex max-w-xl items-center justify-between gap-4 p-5">
        <h1 className="text-2xl font-medium">
          {user.name ? `Welcome, ${user.name}` : "Welcome to Mizan"}
        </h1>
        <UserButton appearance={{ elements: { avatarBox: "size-11!" } }} />
      </header>
    </main>
  );
}
