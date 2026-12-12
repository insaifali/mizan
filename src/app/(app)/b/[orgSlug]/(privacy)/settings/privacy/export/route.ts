import { notFound } from "next/navigation";
import { requireMembership, requireUser } from "@/server/auth";
import { attachmentStorage } from "@/server/business/attachment-storage";
import { organisationExportData, organisationZip } from "@/server/business/organisation-export";
import { allowOperation, rateLimitResponse } from "@/server/operation-limit";

export const maxDuration = 300;

export async function GET(request: Request, { params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  const { organisationId } = await requireMembership(orgSlug, ["OWNER"], { allowArchived: true });
  const { id } = await requireUser();
  if (!(await allowOperation(id, organisationId, "organisationExport")))
    return rateLimitResponse("organisationExport");
  const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };
  const data = await organisationExportData(organisationId, id).catch(() => undefined);
  if (data === undefined)
    return new Response(
      "The export is temporarily unavailable. Check the workspace configuration.",
      { status: 503, headers },
    );
  if (data === null) notFound();
  const storage = attachmentStorage();
  if (data.attachments.length && !storage)
    return new Response("Configure private attachment storage before exporting this workspace.", {
      status: 503,
      headers,
    });

  return new Response(organisationZip(data, storage, request.signal), {
    headers: {
      ...headers,
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="mizan-${orgSlug}.zip"`,
    },
  });
}
