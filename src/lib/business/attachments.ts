import { z } from "zod";
import { recordId } from "./sales";

export const maxAttachmentBytes = 10 * 1024 * 1024;
export const attachmentOwner = z.enum(["sales", "purchases", "expenses", "payments"]);
export const attachmentDocument = z.object({ kind: attachmentOwner, id: recordId });
export type AttachmentDocument = z.infer<typeof attachmentDocument>;

export function cleanAttachmentName(name: string) {
  return (
    name
      .split(/[\\/]/)
      .at(-1)
      ?.replace(/[^a-zA-Z0-9 ._()-]/g, "_")
      .trim()
      .slice(0, 150) || "attachment"
  );
}
