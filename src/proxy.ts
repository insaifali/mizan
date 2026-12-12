import { clerkMiddleware } from "@clerk/nextjs/server";

export default clerkMiddleware(
  async (auth, request) => {
    const { pathname } = request.nextUrl;
    const publicPaths = ["/sign-in", "/sign-up", "/__clerk"];
    if (
      pathname === "/" ||
      pathname === "/api/cron/compliance" ||
      /^\/b\/[a-z0-9-]{1,80}\/invites\/accept$/.test(pathname) ||
      publicPaths.some((path) => pathname === path || pathname.startsWith(`${path}/`))
    ) {
      return;
    }
    await auth.protect();
  },
  { signInUrl: "/sign-in", signUpUrl: "/sign-up" },
);

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
    "/reports/:path*",
    "/b/:orgSlug/tax/vat/:periodStart/schedule.csv",
    "/b/:orgSlug/tax/sscl/schedule.csv",
    "/b/:orgSlug/tax/periods/:tax/:start/snapshot.csv",
    "/__clerk/(.*)",
  ],
};
