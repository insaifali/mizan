import "server-only";
import { cache } from "react";
import { auth, currentUser } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";

const DEFAULT_TAX_PROFILE_ID = "preset-lk-2026-27";

export const requireUser = cache(async () => {
  const { userId } = await auth.protect();
  const existingUser = await prisma.user.findUnique({ where: { clerkId: userId } });
  if (existingUser) return existingUser;

  const account = await currentUser();
  if (!account) throw new Error("Could not load the signed-in Clerk account.");

  return prisma.user.upsert({
    where: { clerkId: userId },
    create: {
      clerkId: userId,
      name: account.fullName,
      email: account.primaryEmailAddress?.emailAddress ?? null,
      taxProfileId: DEFAULT_TAX_PROFILE_ID,
    },
    // A simultaneous first visit can create the row before this request gets here.
    update: { clerkId: userId },
  });
});

export const getCurrentUser = cache(async () => {
  const user = await requireUser();
  if (!user.onboardingComplete) redirect("/onboarding");
  if (!user.hasPersonal) redirect("/start");
  return user;
});
