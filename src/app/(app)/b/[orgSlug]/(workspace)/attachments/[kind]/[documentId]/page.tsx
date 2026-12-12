import Link from "next/link";
import { notFound } from "next/navigation";
import { AttachmentUpload } from "@/components/business/attachment-upload";
import { attachmentDocument } from "@/lib/business/attachments";
import { DOCUMENT_WRITERS } from "@/lib/business/sales";
import { prisma } from "@/lib/db";
import { requireMembership } from "@/server/auth";
import { attachmentOwnerDetails } from "@/server/business/attachment-data";
import { attachmentStorage } from "@/server/business/attachment-storage";

const documentLabels = {
  sales: "Sales",
  purchases: "Purchases",
  expenses: "Expenses",
  payments: "Payments & WHT",
};

export default async function AttachmentsPage({
  params,
}: {
  params: Promise<{ orgSlug: string; kind: string; documentId: string }>;
}) {
  const { orgSlug, kind, documentId } = await params;
  const { organisationId, role } = await requireMembership(orgSlug);
  const parsed = attachmentDocument.safeParse({ kind, id: documentId });
  if (!parsed.success) notFound();
  const document = parsed.data;
  const owner = await attachmentOwnerDetails(organisationId, document);
  if (!owner) notFound();
  const attachments = await prisma.attachment.findMany({
    where: { organisationId, ownerType: document.kind, ownerId: document.id },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { id: true, fileName: true, sizeBytes: true },
  });
  const base = `/b/${orgSlug}`;
  return (
    <div className="space-y-4 pt-5 sm:px-2">
      <Link
        className="inline-flex min-h-11 items-center underline"
        href={`${base}/${document.kind}`}
      >
        Back to {documentLabels[document.kind]}
      </Link>
      <h1 className="text-3xl font-medium">Attachments</h1>
      <p>{owner.label}</p>
      <section className="panel space-y-4 p-5">
        {DOCUMENT_WRITERS.some((allowed) => allowed === role) &&
          (attachmentStorage() ? (
            <AttachmentUpload slug={orgSlug} document={document} />
          ) : (
            <p>Private attachment storage is not configured.</p>
          ))}
        {attachments.length ? (
          <ul className="divide-y">
            {attachments.map(({ id, fileName, sizeBytes }) => (
              <li key={id} className="flex flex-wrap items-center justify-between gap-x-3">
                <span className="wrap-anywhere">
                  {fileName}{" "}
                  <span className="text-sm text-muted-foreground">
                    · {Math.ceil(sizeBytes / 1024)} KB
                  </span>
                </span>
                <a
                  className="inline-flex min-h-11 items-center underline"
                  href={`${base}/attachments/download/${id}`}
                >
                  Download<span className="sr-only"> {fileName}</span>
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p>No attachments yet.</p>
        )}
      </section>
    </div>
  );
}
