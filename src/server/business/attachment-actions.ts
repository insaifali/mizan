"use server";

import { createHash, randomUUID } from "node:crypto";
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  attachmentDocument,
  cleanAttachmentName,
  maxAttachmentBytes,
} from "@/lib/business/attachments";
import { DOCUMENT_WRITERS } from "@/lib/business/sales";
import { prisma } from "@/lib/db";
import { allowOperation } from "@/server/operation-limit";
import { writeAudit } from "@/server/audit";
import { requireMembership, requireUser } from "@/server/auth";
import { attachmentMime } from "./attachment-content";
import { attachmentOwnerDetails } from "./attachment-data";
import { attachmentStorage } from "./attachment-storage";
import { lockForRoles } from "./organisation-lock";
import { assertOpenPeriods, BusinessDocumentError } from "./period-lock";

const uploadInput = z.object({
  document: attachmentDocument,
  size: z.number().int().min(1).max(maxAttachmentBytes),
});
const finishInput = uploadInput.extend({
  uploadId: z.uuid(),
  fileName: z.string().min(1).max(255),
});

export async function startAttachmentUpload(slug: string, input: unknown) {
  const { organisationId } = await requireMembership(slug, DOCUMENT_WRITERS);
  const user = await requireUser();
  const parsed = uploadInput.safeParse(input);
  if (!parsed.success) return { error: "Choose a file between 1 byte and 10 MB." };
  const { document, size } = parsed.data;
  const storage = attachmentStorage();
  if (!storage) return { error: "Private attachment storage is not configured." };
  if (!(await allowOperation(user.id, organisationId, "upload")))
    return { error: "Too many attachment uploads. Try again in 10 minutes." };
  const owner = await attachmentOwnerDetails(organisationId, document);
  if (!owner) return { error: "This document is unavailable." };
  try {
    await assertOpenPeriods(prisma, organisationId, [owner.date], owner.taxTypes, user.id, false);
    const uploadId = randomUUID();
    const key = `pending/${organisationId}/${user.id}/${document.kind}/${document.id}/${uploadId}`;
    const url = await getSignedUrl(
      storage.client,
      new PutObjectCommand({
        Bucket: storage.bucket,
        Key: key,
        ContentLength: size,
      }),
      { expiresIn: 120, signableHeaders: new Set(["content-length"]) },
    );
    return { url, uploadId };
  } catch (error) {
    return {
      error: error instanceof BusinessDocumentError ? error.message : "The upload could not start.",
    };
  }
}

export async function finishAttachmentUpload(slug: string, input: unknown) {
  const { organisationId } = await requireMembership(slug, DOCUMENT_WRITERS);
  const user = await requireUser();
  const parsed = finishInput.safeParse(input);
  if (!parsed.success) return { error: "Invalid attachment." };
  const { document, size, uploadId, fileName: originalName } = parsed.data;
  const storage = attachmentStorage();
  if (!storage) return { error: "Private attachment storage is not configured." };
  if (!(await allowOperation(user.id, organisationId, "finalizeUpload")))
    return { error: "Too many attachment uploads. Try again in 10 minutes." };
  const { client, bucket: Bucket } = storage;
  const owner = await attachmentOwnerDetails(organisationId, document);
  if (!owner) return { error: "This document is unavailable." };
  const existingWhere = {
    organisationId,
    id: uploadId,
    ownerType: document.kind,
    ownerId: document.id,
    uploadedById: user.id,
  };
  if (await prisma.attachment.findFirst({ where: existingWhere, select: { id: true } }))
    return { success: true };
  const staged = `pending/${organisationId}/${user.id}/${document.kind}/${document.id}/${uploadId}`;
  const finalKey = `documents/${organisationId}/${randomUUID()}`;
  let stored = false;

  try {
    const remote = await client.send(new GetObjectCommand({ Bucket, Key: staged }));
    if (!remote.Body) return { error: "The uploaded file could not be read." };
    const stream = remote.Body.transformToWebStream();
    if (remote.ContentLength !== size) {
      await stream.cancel();
      return { error: "The uploaded file size did not match." };
    }

    const reader = stream.getReader();
    const bytes = Buffer.alloc(size);
    let offset = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (offset + value.length > size) {
        await reader.cancel();
        return { error: "The uploaded file is too large." };
      }
      bytes.set(value, offset);
      offset += value.length;
    }
    if (offset !== size) return { error: "The uploaded file is incomplete." };

    const mimeType = await attachmentMime(bytes);
    if (!mimeType) return { error: "Choose a valid PDF, PNG, JPG or comma-separated CSV." };
    const fileName = cleanAttachmentName(originalName);
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    await client.send(
      new PutObjectCommand({
        Bucket,
        Key: finalKey,
        Body: bytes,
        ContentLength: size,
        ContentType: mimeType,
        ContentDisposition: `attachment; filename="${fileName}"`,
        CacheControl: "private, no-store",
      }),
    );
    stored = true;
    await prisma.$transaction(
      async (tx) => {
        await lockForRoles(tx, organisationId, user.id, DOCUMENT_WRITERS);
        const current = await attachmentOwnerDetails(organisationId, document, tx);
        if (!current) throw new BusinessDocumentError("This document is unavailable.");
        await assertOpenPeriods(
          tx,
          organisationId,
          [current.date],
          current.taxTypes,
          user.id,
          false,
        );
        await tx.attachment.create({
          data: {
            ...existingWhere,
            storageKey: finalKey,
            fileName,
            sizeBytes: size,
            mimeType,
            sha256,
          },
        });
        await writeAudit(tx, {
          organisationId,
          actorUserId: user.id,
          action: "upload_attachment",
          entityType: "Attachment",
          entityId: uploadId,
        });
      },
      { isolationLevel: "Serializable" },
    );
    revalidatePath(`/b/${slug}/attachments/${document.kind}/${document.id}`);
    return { success: true };
  } catch (error) {
    const existing = await prisma.attachment
      .findFirst({ where: existingWhere, select: { storageKey: true } })
      .catch(() => undefined);
    if (stored && existing !== undefined && existing?.storageKey !== finalKey) {
      await client.send(new DeleteObjectCommand({ Bucket, Key: finalKey })).catch(() => undefined);
    }
    if (existing) return { success: true };
    return {
      error:
        error instanceof BusinessDocumentError
          ? error.message
          : "The attachment could not be saved. Try again.",
    };
  } finally {
    await client.send(new DeleteObjectCommand({ Bucket, Key: staged })).catch(() => undefined);
  }
}
