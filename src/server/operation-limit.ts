import "server-only";
import { prisma } from "@/lib/db";

const limits = {
  export: { count: 30, seconds: 60 },
  organisationExport: { count: 3, seconds: 600 },
  upload: { count: 20, seconds: 600 },
  finalizeUpload: { count: 20, seconds: 600 },
  attachmentDownload: { count: 60, seconds: 60 },
};

export async function allowOperation(
  userId: string,
  organisationId: string | null,
  action: keyof typeof limits,
) {
  const { count, seconds } = limits[action];
  const scope = organisationId ?? "personal";
  // The upsert checks and consumes a slot atomically across all server instances.
  const result = await prisma.$queryRaw<{ count: number }[]>`
    INSERT INTO "OperationLimit" ("userId", "scope", "action", "count", "expiresAt")
    VALUES (${userId}, ${scope}, ${action}, 1, timezone('UTC', statement_timestamp()) + ${seconds} * interval '1 second')
    ON CONFLICT ("userId", "scope", "action") DO UPDATE SET
      "count" = CASE WHEN "OperationLimit"."expiresAt" <= timezone('UTC', statement_timestamp())
        THEN 1 ELSE "OperationLimit"."count" + 1 END,
      "expiresAt" = CASE WHEN "OperationLimit"."expiresAt" <= timezone('UTC', statement_timestamp())
        THEN EXCLUDED."expiresAt" ELSE "OperationLimit"."expiresAt" END
    WHERE "OperationLimit"."expiresAt" <= timezone('UTC', statement_timestamp())
       OR "OperationLimit"."count" < ${count}
    RETURNING "count"
  `;
  return result.length > 0;
}

export function rateLimitResponse(action: keyof typeof limits) {
  return new Response("Too many requests. Try again shortly.", {
    status: 429,
    headers: {
      "Cache-Control": "private, no-store",
      "Retry-After": String(limits[action].seconds),
    },
  });
}
