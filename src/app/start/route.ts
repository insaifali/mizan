import { redirect } from "next/navigation";
import { workspaceDestination } from "@/lib/business/workspaces";
import { getWorkspaceMemberships, requireUser } from "@/server/auth";

export async function GET() {
  const user = await requireUser();
  if (!user.onboardingComplete) redirect("/onboarding");
  redirect(workspaceDestination(user, await getWorkspaceMemberships()));
}
