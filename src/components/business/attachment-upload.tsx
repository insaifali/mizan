"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { maxAttachmentBytes, type AttachmentDocument } from "@/lib/business/attachments";
import {
  finishAttachmentUpload,
  startAttachmentUpload,
} from "@/server/business/attachment-actions";

export function AttachmentUpload({
  slug,
  document,
}: {
  slug: string;
  document: AttachmentDocument;
}) {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const file = new FormData(form).get("attachment");
    if (!(file instanceof File) || file.size < 1 || file.size > maxAttachmentBytes) {
      setMessage("Choose a file between 1 byte and 10 MB.");
      return;
    }
    setPending(true);
    setMessage("");
    try {
      const started = await startAttachmentUpload(slug, { document, size: file.size });
      if (!started.url) {
        setMessage(started.error ?? "The upload could not start.");
        return;
      }
      const response = await fetch(started.url, { method: "PUT", body: file, redirect: "error" });
      if (!response.ok) {
        setMessage("The upload failed. Try again.");
        return;
      }
      const result = await finishAttachmentUpload(slug, {
        document,
        size: file.size,
        uploadId: started.uploadId,
        fileName: file.name,
      });
      if (result.success) form.reset();
      setMessage(
        result.success
          ? "Attachment saved."
          : (result.error ?? "The attachment could not be saved."),
      );
    } catch {
      setMessage("The attachment could not be uploaded. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={upload} className="space-y-3">
      <label className="grid gap-2 font-medium">
        Choose a file
        <input
          className="block min-h-11 max-w-full text-sm file:mr-3 file:rounded-lg file:border file:bg-panel-raised file:px-3 file:py-2"
          type="file"
          name="attachment"
          accept=".pdf,.png,.jpg,.jpeg,.csv"
          required
          disabled={pending}
        />
      </label>
      <p className="text-sm text-muted-foreground">PDF, PNG, JPG or CSV. Maximum 10 MB.</p>
      <Button type="submit" disabled={pending}>
        {pending ? "Uploading…" : "Upload attachment"}
      </Button>
      {message && <p role="status">{message}</p>}
    </form>
  );
}
