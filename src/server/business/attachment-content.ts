import { parse } from "csv-parse/sync";
import { fileTypeFromBuffer } from "file-type";
import { maxAttachmentBytes } from "@/lib/business/attachments";

const allowed = new Set(["application/pdf", "image/png", "image/jpeg"]);

export async function attachmentMime(bytes: Uint8Array) {
  if (!bytes.length || bytes.length > maxAttachmentBytes) return null;
  try {
    const detected = await fileTypeFromBuffer(bytes);
    if (detected) return allowed.has(detected.mime) ? detected.mime : null;

    const value = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    if (/^[\s\uFEFF]*</u.test(value) || /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/u.test(value))
      return null;
    let rows = 0;
    parse(value, {
      bom: true,
      skip_empty_lines: true,
      on_record: (record: string[]) => {
        if (record.length < 2) throw new Error("Expected comma-separated columns");
        rows++;
        return null;
      },
    });
    return rows ? "text/csv" : null;
  } catch {
    return null;
  }
}
