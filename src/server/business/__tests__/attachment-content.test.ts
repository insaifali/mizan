import { describe, expect, it } from "vitest";
import { cleanAttachmentName, maxAttachmentBytes } from "@/lib/business/attachments";
import { attachmentMime } from "../attachment-content";

describe("business attachment validation", () => {
  it("recognizes permitted file contents without a browser MIME type or filename", async () => {
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aZ9sAAAAASUVORK5CYII=",
      "base64",
    );
    expect(await attachmentMime(png)).toBe("image/png");
    expect(await attachmentMime(Buffer.from('Name,Amount\r\n"A, B",500\r\n'))).toBe("text/csv");
  });

  it("rejects unsupported or malformed content and enforces the size limit", async () => {
    expect(await attachmentMime(Buffer.from("<svg>one,two</svg>"))).toBeNull();
    expect(await attachmentMime(Buffer.from("NAME,AMOUNT\nonly-one-column"))).toBeNull();
    expect(await attachmentMime(Buffer.alloc(maxAttachmentBytes + 1))).toBeNull();
    expect(await attachmentMime(Buffer.alloc(0))).toBeNull();
  });

  it("cleans path segments and unsafe download filename characters", () => {
    expect(cleanAttachmentName('../test\\invoice".pdf')).toBe("invoice_.pdf");
  });
});
