import "server-only";
import { createHash } from "node:crypto";
import { Readable } from "node:stream";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { ZipFile } from "yazl";
import { cleanAttachmentName } from "@/lib/business/attachments";
import { smtpSettings } from "@/lib/business/smtp";
import { encodeVatCsv } from "@/lib/business/vat-csv";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/server/audit";
import { attachmentStorage } from "./attachment-storage";
import { decryptIdentifier } from "./encryption";
import { lockOrganisation } from "./organisation-row-lock";

function csv(rows: Record<string, unknown>[]) {
  const keys = Object.keys(rows[0] ?? { id: null });
  return encodeVatCsv([
    keys,
    ...rows.map((row) =>
      keys.map((key) => {
        const value = row[key];
        if (value == null) return "";
        if (value instanceof Date) return value.toISOString();
        if (typeof value === "object") return JSON.stringify(value);
        return String(value);
      }),
    ),
  ]);
}

export async function organisationExportData(organisationId: string, actorUserId: string) {
  return prisma.$transaction(
    async (tx) => {
      await lockOrganisation(tx, organisationId);
      const org = await tx.organisation.findFirst({
        where: {
          id: organisationId,
          purgeStartedAt: null,
          memberships: { some: { userId: actorUserId, role: "OWNER" } },
        },
        select: {
          id: true,
          slug: true,
          legalName: true,
          entityType: true,
          countryCode: true,
          currency: true,
          smtpSettings: true,
          tin: true,
          vatNumber: true,
          vatRegistered: true,
          vatFrequency: true,
          ssclRegistered: true,
          citSectorCode: true,
          resident: true,
          yearStartMonth: true,
          yearStartDay: true,
          nextSalesNumber: true,
          createdAt: true,
          updatedAt: true,
          deletionRequestedAt: true,
          retentionHold: true,
        },
      });
      if (!org) return null;
      const where = { organisationId };
      const [
        memberships,
        invitations,
        contacts,
        sales,
        saleLines,
        purchases,
        purchaseLines,
        expenses,
        assets,
        withholding,
        periods,
        payments,
        adjustments,
        rules,
        audit,
        attachments,
        calendar,
        reminders,
      ] = await Promise.all([
        tx.membership.findMany({
          where,
          select: {
            id: true,
            userId: true,
            role: true,
            createdAt: true,
            user: { select: { name: true, email: true } },
          },
        }),
        tx.invitation.findMany({
          where,
          select: { id: true, email: true, role: true, expiresAt: true, acceptedAt: true },
        }),
        tx.party.findMany({ where }),
        tx.salesInvoice.findMany({ where }),
        tx.salesLine.findMany({ where }),
        tx.purchaseInvoice.findMany({ where }),
        tx.purchaseLine.findMany({ where }),
        tx.expense.findMany({ where }),
        tx.fixedAsset.findMany({ where }),
        tx.whtEntry.findMany({ where }),
        tx.taxPeriod.findMany({ where }),
        tx.orgTaxPayment.findMany({ where }),
        tx.citAdjustment.findMany({ where }),
        tx.taxRuleSet.findMany({ where }),
        tx.auditLog.findMany({ where }),
        tx.attachment.findMany({ where }),
        tx.calendarPayment.findMany({ where }),
        tx.calendarReminder.findMany({ where }),
      ]);
      const referencedRuleIds = [
        ...new Set([
          ...withholding.map((row) => row.ruleSetId),
          ...saleLines.flatMap((row) => row.ruleSetIds),
        ]),
      ];
      const sharedRules = await tx.taxRuleSet.findMany({
        where: { organisationId: null, id: { in: referencedRuleIds } },
      });
      function identifiers<T extends { tin: string | null; vatNumber: string | null }>(
        record: T,
        scope: string,
      ) {
        return {
          ...record,
          tin: record.tin && decryptIdentifier(record.tin, scope, "tin"),
          vatNumber: record.vatNumber && decryptIdentifier(record.vatNumber, scope, "vatNumber"),
        };
      }
      await writeAudit(tx, {
        organisationId,
        actorUserId,
        entityType: "Organisation",
        entityId: organisationId,
        action: "export_organisation",
      });
      const { smtpSettings: savedSmtp, ...profile } = org;
      const mail = smtpSettings.safeParse(savedSmtp);
      const files: Record<string, Record<string, unknown>[]> = {
        organisation: [identifiers(profile, organisationId)],
        company_email: mail.success ? [mail.data] : [],
        members: memberships.map(({ user, ...row }) => ({
          ...row,
          name: user.name,
          email: user.email,
        })),
        invitations,
        contacts: contacts.map((row) => identifiers(row, `${organisationId}:party:${row.id}`)),
        sales,
        sales_lines: saleLines,
        purchases,
        purchase_lines: purchaseLines,
        expenses,
        assets,
        withholding,
        tax_periods: periods,
        tax_payments: payments,
        cit_adjustments: adjustments,
        tax_rules: [...rules, ...sharedRules],
        audit,
        attachments: attachments.map((row) => ({
          id: row.id,
          organisationId: row.organisationId,
          ownerType: row.ownerType,
          ownerId: row.ownerId,
          fileName: row.fileName,
          mimeType: row.mimeType,
          sizeBytes: row.sizeBytes,
          sha256: row.sha256,
          uploadedById: row.uploadedById,
          createdAt: row.createdAt,
          archivePath: `attachments/${row.id}/${cleanAttachmentName(row.fileName)}`,
        })),
        calendar_payments: calendar,
        calendar_reminders: reminders,
      };
      return { files, attachments };
    },
    { isolationLevel: "RepeatableRead", timeout: 30_000 },
  );
}

export function organisationZip(
  data: NonNullable<Awaited<ReturnType<typeof organisationExportData>>>,
  storage: ReturnType<typeof attachmentStorage>,
  signal: AbortSignal,
) {
  const zip = new ZipFile();
  const output = zip.outputStream as Readable;
  const transport = new AbortController();
  const cancel = () => {
    transport.abort();
    output.destroy();
  };
  signal.addEventListener("abort", cancel, { once: true });
  output.once("close", () => {
    transport.abort();
    signal.removeEventListener("abort", cancel);
  });
  zip.on("error", () =>
    output.destroy(new Error("The organisation export could not be completed.")),
  );
  const stream = Readable.toWeb(output) as ReadableStream<Uint8Array>;
  if (signal.aborted) {
    cancel();
    return stream;
  }

  for (const [name, rows] of Object.entries(data.files)) {
    zip.addBuffer(Buffer.from(csv(rows)), `data/${name}.csv`, { compressionLevel: 3 });
  }

  for (const attachment of data.attachments) {
    const name = `attachments/${attachment.id}/${cleanAttachmentName(attachment.fileName)}`;
    zip.addReadStreamLazy(name, { size: attachment.sizeBytes, compress: false }, (callback) => {
      void openAttachment().then(
        (body) => callback(null, body),
        () => callback(new Error("Attachment could not be read."), Readable.from([])),
      );
    });

    async function openAttachment() {
      if (!storage || !attachment.storageKey.startsWith(`documents/${attachment.organisationId}/`))
        throw new Error("Attachment storage is unavailable.");
      const object = await storage.client.send(
        new GetObjectCommand({ Bucket: storage.bucket, Key: attachment.storageKey }),
        { abortSignal: transport.signal },
      );
      if (!(object.Body instanceof Readable)) throw new Error("Attachment is unavailable.");
      const body = object.Body;
      if (object.ContentLength !== attachment.sizeBytes) {
        body.destroy();
        throw new Error("Attachment size did not match.");
      }
      const verified = Readable.from(
        (async function* () {
          const hash = createHash("sha256");
          let size = 0;
          for await (const chunk of body) {
            const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
            size += bytes.length;
            if (size > attachment.sizeBytes) throw new Error("Attachment is larger than expected.");
            hash.update(bytes);
            yield bytes;
          }
          if (size !== attachment.sizeBytes || hash.digest("hex") !== attachment.sha256)
            throw new Error("Attachment integrity check failed.");
        })(),
      );
      verified.once("error", () => output.destroy(new Error("Attachment could not be read.")));
      return verified;
    }
  }

  zip.end();
  return stream;
}
