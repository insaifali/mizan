"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { SmtpSettings } from "@/lib/business/smtp";
import { saveInviteEmailSettings } from "@/server/business/invite-email-settings";

export function InviteEmailForm({
  slug,
  settings,
}: {
  slug: string;
  settings: SmtpSettings | null;
}) {
  const [state, action, pending] = useActionState(saveInviteEmailSettings.bind(null, slug), {});
  const [provider, setProvider] = useState(settings?.provider ?? "custom");
  const [login, setLogin] = useState(settings?.username ?? "");
  const google = provider === "google" || /@(gmail|googlemail)\.com$/i.test(login.trim());
  return (
    <form action={action} className="panel max-w-3xl space-y-4 p-5">
      <h2 className="text-xl font-medium">Company email</h2>
      <p className="text-sm text-muted-foreground">
        Use your company mailbox to send invitations. Enter the outgoing SMTP settings from your
        mail provider.
      </p>
      <label className="grid gap-2 text-sm font-medium">
        Mail provider
        <select
          className="min-h-11 rounded-lg border bg-panel-raised px-3"
          name="provider"
          value={provider}
          onChange={(event) => setProvider(event.target.value as SmtpSettings["provider"])}
        >
          <option value="custom">Company SMTP</option>
          <option value="google">Gmail or Google Workspace</option>
        </select>
      </label>
      <label className="grid gap-2 text-sm font-medium">
        SMTP username
        <Input
          name="username"
          required
          value={login}
          autoComplete="off"
          onChange={(event) => setLogin(event.target.value)}
          placeholder="info@example.com"
        />
      </label>
      {google ? (
        <p className="text-sm text-muted-foreground">
          Outgoing server smtp.gmail.com · Port 465 · SSL/TLS
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-2 text-sm font-medium">
            Outgoing SMTP server
            <Input
              name="host"
              required
              defaultValue={settings?.provider === "custom" ? settings.host : ""}
              placeholder="mail.example.com"
            />
          </label>
          <label className="grid gap-2 text-sm font-medium">
            SMTP port and encryption
            <select
              className="min-h-11 rounded-lg border bg-panel-raised px-3"
              name="port"
              defaultValue={settings?.port ?? "465"}
            >
              <option value="465">465 · SSL/TLS</option>
              <option value="587">587 · STARTTLS</option>
              <option value="2525">2525 · STARTTLS</option>
            </select>
          </label>
        </div>
      )}
      <label className="grid gap-2 text-sm font-medium">
        Sender email address
        <Input
          type="email"
          name="from"
          maxLength={254}
          defaultValue={settings?.from ?? ""}
          placeholder="Defaults to the SMTP username"
        />
      </label>
      <label className="grid gap-2 text-sm font-medium">
        {google ? "Google app password" : "SMTP password"}
        <Input
          type="password"
          name="password"
          required={!settings}
          autoComplete="new-password"
          maxLength={1024}
        />
      </label>
      {google && (
        <p className="text-sm text-muted-foreground">
          Use an{" "}
          <a
            className="underline"
            href="https://support.google.com/accounts/answer/185833"
            target="_blank"
            rel="noreferrer"
          >
            app password
          </a>{" "}
          from your Google account.
        </p>
      )}
      {settings && (
        <p className="text-sm text-muted-foreground">
          Leave the password blank to keep it for the same SMTP connection.
        </p>
      )}
      {state.error && (
        <p role="alert" className="text-sm text-danger">
          {state.error}
        </p>
      )}
      {state.success && (
        <p role="status" className="text-sm">
          {state.success}
        </p>
      )}
      <Button disabled={pending} type="submit">
        Save email settings
      </Button>
    </form>
  );
}
