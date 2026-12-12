import { createHash, timingSafeEqual } from "node:crypto";
import { purgeExpiredOrganisations } from "@/server/business/organisation-purge";

export const maxDuration = 300;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const digest = (value: string) => createHash("sha256").update(value).digest();
  const headers = { "Cache-Control": "no-store" };
  if (
    !secret ||
    !timingSafeEqual(digest(request.headers.get("authorization") ?? ""), digest(`Bearer ${secret}`))
  ) {
    return new Response("Unauthorized", { status: 401, headers });
  }

  const result = await purgeExpiredOrganisations();
  return Response.json(result, { status: result.failed ? 500 : 200, headers });
}
