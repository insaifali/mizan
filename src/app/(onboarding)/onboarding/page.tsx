import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Building2, Scale } from "lucide-react";
import { UserButton } from "@clerk/nextjs";
import { AuthProvider } from "@/components/auth-provider";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { BusinessOnboardingForm } from "@/components/workspaces/business-onboarding-form";
import { enablePersonalWorkspace } from "@/server/business/workspaces";
import { requireUser } from "@/server/auth";

export const metadata: Metadata = { title: "Workspace setup" };

export default async function Onboarding({ searchParams }: PageProps<"/onboarding">) {
  const [{ add, type }, user] = await Promise.all([searchParams, requireUser()]);
  const adding = user.onboardingComplete;
  if (adding && add !== "personal" && add !== "business") redirect("/start");
  if (adding && add === "personal" && user.hasPersonal) redirect("/dashboard");
  const intent = adding ? "add" : "initial";
  const showBusiness = adding ? add === "business" : type === "business";

  return (
    <AuthProvider>
      <main className="mx-auto max-w-3xl space-y-4 px-3 py-5 sm:px-5 sm:py-10">
        <div className="flex items-center justify-between gap-2">
          <span className="text-lg font-medium">Mizan</span>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <UserButton appearance={{ elements: { avatarBox: "size-11!" } }} />
          </div>
        </div>
        <header>
          <h1 className="text-4xl font-medium tracking-tight">
            {adding
              ? showBusiness
                ? "Add a business workspace"
                : "Add a personal workspace"
              : "Choose a workspace"}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            You can add another workspace later from the workspace switcher.
          </p>
        </header>
        {!adding && (
          <div className="grid gap-3 sm:grid-cols-2">
            <form action={enablePersonalWorkspace}>
              <input type="hidden" name="intent" value={intent} />
              <button className="panel flex h-full w-full flex-col items-start gap-2 p-5 text-left hover:bg-panel-raised">
                <Scale className="text-gold" strokeWidth={1.75} />
                <span className="text-xl font-medium">Personal</span>
                <span className="text-sm text-muted-foreground">
                  Track income, expenses, personal tax and zakat.
                </span>
              </button>
            </form>
            <Link
              href="/onboarding?type=business"
              aria-current={showBusiness ? "true" : undefined}
              className="panel flex flex-col items-start gap-2 p-5 hover:bg-panel-raised aria-current:ring-2 aria-current:ring-primary"
            >
              <Building2 className="text-gold" strokeWidth={1.75} />
              <span className="text-xl font-medium">Business</span>
              <span className="text-sm text-muted-foreground">
                Set up a workspace for VAT, SSCL, WHT and corporate tax.
              </span>
            </Link>
          </div>
        )}
        {showBusiness && <BusinessOnboardingForm intent={intent} />}
        {adding && !showBusiness && (
          <form action={enablePersonalWorkspace} className="panel space-y-3 p-5">
            <input type="hidden" name="intent" value={intent} />
            <p className="text-sm text-muted-foreground">
              Start tracking your personal income, expenses, wealth and zakat.
            </p>
            <Button type="submit">Create personal workspace</Button>
          </form>
        )}
        {adding && (
          <Button asChild variant="ghost">
            <Link href="/start">Back to workspace</Link>
          </Button>
        )}
      </main>
    </AuthProvider>
  );
}
