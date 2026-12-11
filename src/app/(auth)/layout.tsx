import Link from "next/link";
import { AuthProvider } from "@/components/auth-provider";

export default function AuthLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <AuthProvider>
      <main className="p-0 sm:p-3">
        <div className="app-frame flex min-h-dvh flex-col items-center justify-center gap-6 px-3 py-6 sm:min-h-[calc(100dvh-1.5rem)]">
          <Link href="/" className="flex min-h-11 items-center gap-3 text-lg font-medium">
            <span className="grid size-11 place-items-center rounded-lg bg-gold font-semibold text-gold-foreground">
              M
            </span>
            Mizan
          </Link>
          {children}
        </div>
      </main>
    </AuthProvider>
  );
}
