import { r2Endpoint } from "@/lib/business/r2-endpoint";
import { clerkMiddleware } from "@clerk/nextjs/server";

const storageOrigin = r2Endpoint(process.env.ATTACHMENT_R2_ENDPOINT);

export default clerkMiddleware(
  async (auth, request) => {
    const { pathname } = request.nextUrl;
    const publicPaths = ["/sign-in", "/sign-up", "/__clerk"];
    const legalPages = ["/privacy", "/terms", "/dpa", "/sub-processors"];
    if (
      pathname === "/" ||
      pathname === "/api/cron/compliance" ||
      pathname === "/api/cron/privacy" ||
      legalPages.includes(pathname) ||
      /^\/b\/[a-z0-9-]{1,80}\/invites\/accept$/.test(pathname) ||
      publicPaths.some((path) => pathname === path || pathname.startsWith(`${path}/`))
    ) {
      return;
    }
    await auth.protect();
  },
  {
    signInUrl: "/sign-in",
    signUpUrl: "/sign-up",
    ...(process.env.NODE_ENV === "production" && {
      contentSecurityPolicy: {
        directives: {
          "base-uri": ["self"],
          "object-src": ["none"],
          "frame-ancestors": ["none"],
          "img-src": ["data:", "blob:"],
          ...(storageOrigin ? { "connect-src": [storageOrigin] } : {}),
        },
      },
    }),
  },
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
