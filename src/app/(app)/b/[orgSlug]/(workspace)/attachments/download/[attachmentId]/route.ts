import { allowOperation, rateLimitResponse } from "@/server/operation-limit";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { notFound } from "next/navigation";
import { attachmentDocument } from "@/lib/business/attachments";
import { recordId } from "@/lib/business/sales";
import { prisma } from "@/lib/db";
import { requireMembership, requireUser } from "@/server/auth";
import { attachmentOwnerDetails } from "@/server/business/attachment-data";
import { attachmentStorage } from "@/server/business/attachment-storage";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ orgSlug: string; attachmentId: string }> },
) {
  const { orgSlug, attachmentId } = await params;
  const { organisationId } = await requireMembership(orgSlug);
  if (!recordId.safeParse(attachmentId).success) notFound();
  const attachment = await prisma.attachment.findFirst({
    where: { organisationId, id: attachmentId },
    select: { storageKey: true, ownerType: true, ownerId: true },
  });
  if (!attachment?.storageKey.startsWith(`documents/${organisationId}/`)) notFound();
  const document = attachmentDocument.safeParse({
    kind: attachment.ownerType,
    id: attachment.ownerId,
  });
  if (!document.success || !(await attachmentOwnerDetails(organisationId, document.data)))
    notFound();
  const user = await requireUser();
  if (!(await allowOperation(user.id, organisationId, "attachmentDownload")))
    return rateLimitResponse("attachmentDownload");
  const storage = attachmentStorage();
  const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };
  if (!storage)
    return new Response("Private attachment storage is unavailable.", { status: 503, headers });

  const location = await getSignedUrl(
    storage.client,
    new GetObjectCommand({
      Bucket: storage.bucket,
      Key: attachment.storageKey,
    }),
    { expiresIn: 60 },
  );
  return new Response(null, { status: 303, headers: { ...headers, Location: location } });
}
