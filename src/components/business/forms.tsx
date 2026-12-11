"use client";

import { useActionState, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { sectors, vatFrequencies } from "@/lib/business/workspaces";
import { inviteToken, roles, type BusinessFormState } from "@/lib/business/team";
import type { Role } from "@/generated/prisma/enums";
import {
  acceptBusinessInvitation,
  inviteBusinessMember,
  revokeBusinessInvitation,
  updateBusinessMember,
} from "@/server/business/members";
import {
  revealOrganisationIdentifiers,
  saveOrganisationSettings,
} from "@/server/business/settings";

const selectClass = "min-h-11 w-full rounded-lg border bg-panel-raised px-3 text-sm";
const initial: BusinessFormState = {};

function Feedback({ state }: { state: BusinessFormState }) {
  if (state.error)
    return (
      <p role="alert" className="text-sm text-danger">
        {state.error}
      </p>
    );
  return state.success ? (
    <p role="status" className="text-sm text-muted-foreground">
      {state.success}
    </p>
  ) : null;
}

export function OrganisationSettingsForm({
  slug,
  settings,
}: {
  slug: string;
  settings: {
    legalName: string;
    citSectorCode: string | null;
    vatRegistered: boolean;
    vatFrequency: string | null;
    ssclRegistered: boolean;
    tin: string | null;
    vatNumber: string | null;
  };
}) {
  const [state, action, pending] = useActionState(
    saveOrganisationSettings.bind(null, slug),
    initial,
  );
  const [vatRegistered, setVatRegistered] = useState(settings.vatRegistered);
  return (
    <form action={action} className="panel grid max-w-3xl gap-4 p-5">
      <h2 className="text-xl font-medium">Organisation profile</h2>
      <label className="grid gap-2 text-sm font-medium">
        Legal business name
        <Input
          name="legalName"
          autoComplete="organization"
          defaultValue={settings.legalName}
          minLength={2}
          maxLength={160}
          required
        />
      </label>
      <label className="grid gap-2 text-sm font-medium">
        Business sector
        <select
          className={selectClass}
          name="citSectorCode"
          defaultValue={settings.citSectorCode ?? "OTHER"}
        >
          {Object.entries(sectors).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        {(
          [
            ["tin", "TIN", settings.tin],
            ["vatNumber", "VAT number", settings.vatNumber],
          ] as const
        ).map(([field, label, masked]) => (
          <div key={field} className="grid gap-2">
            <label className="grid gap-2 text-sm font-medium">
              {label}
              <Input
                name={field}
                autoComplete="off"
                maxLength={40}
                placeholder={masked ?? "Enter a number"}
              />
            </label>
            {masked && (
              <label className="flex min-h-11 items-center gap-2 text-sm">
                <input
                  name={field === "tin" ? "clearTin" : "clearVatNumber"}
                  type="checkbox"
                  className="accent-primary"
                />{" "}
                Remove saved {label}
              </label>
            )}
          </div>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">
        Leave identifier fields blank to keep their saved values.
      </p>
      <div className="grid gap-2 border-t pt-4">
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="vatRegistered"
            checked={vatRegistered}
            onChange={(event) => setVatRegistered(event.currentTarget.checked)}
            className="accent-primary"
          />{" "}
          VAT registered
        </label>
        {vatRegistered && (
          <label className="grid gap-2 text-sm font-medium">
            VAT filing frequency
            <select
              name="vatFrequency"
              required
              defaultValue={settings.vatFrequency ?? ""}
              className={selectClass}
            >
              <option value="" disabled>
                Choose frequency
              </option>
              {Object.entries(vatFrequencies).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="ssclRegistered"
            defaultChecked={settings.ssclRegistered}
            className="accent-primary"
          />{" "}
          SSCL registered
        </label>
      </div>
      <Feedback state={state} />
      <Button type="submit" disabled={pending} className="justify-self-start">
        {pending ? "Saving…" : "Save settings"}
      </Button>
    </form>
  );
}

export function RevealIdentifiers({ slug }: { slug: string }) {
  const [state, action, pending] = useActionState(
    async () => revealOrganisationIdentifiers(slug),
    null,
  );
  const [hidden, setHidden] = useState<typeof state>(null);
  const show = state !== null && state !== hidden;
  return (
    <section className="panel max-w-3xl space-y-3 p-5">
      <h2 className="text-lg font-medium">Saved identifiers</h2>
      {show &&
        state &&
        ("error" in state ? (
          <p role="alert" className="text-sm text-danger">
            {state.error}
          </p>
        ) : (
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">TIN</dt>
              <dd className="wrap-anywhere">{state.tin ?? "None"}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">VAT number</dt>
              <dd className="wrap-anywhere">{state.vatNumber ?? "None"}</dd>
            </div>
          </dl>
        ))}
      {show ? (
        <Button type="button" variant="outline" onClick={() => setHidden(state)}>
          Hide identifiers
        </Button>
      ) : (
        <form action={action}>
          <Button type="submit" variant="outline" disabled={pending}>
            Reveal identifiers
          </Button>
        </form>
      )}
      {pending && (
        <p role="status" className="text-sm text-muted-foreground">
          Loading identifiers…
        </p>
      )}
    </section>
  );
}

export function InviteMemberForm({ slug }: { slug: string }) {
  const [state, action, pending] = useActionState(
    (_previous: BusinessFormState, form: FormData) => inviteBusinessMember(slug, form),
    initial,
  );
  return (
    <form action={action} className="panel grid gap-3 p-5">
      <h2 className="text-lg font-medium">Invite a member</h2>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,0.5fr)]">
        <label className="grid gap-2 text-sm font-medium">
          Email address
          <Input name="email" type="email" required maxLength={254} />
        </label>
        <label className="grid gap-2 text-sm font-medium">
          Role
          <select name="role" aria-label="Role" defaultValue="VIEWER" className={selectClass}>
            {Object.entries(roles).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="text-sm text-muted-foreground">
        The invite expires after seven days and can only be accepted by an account with the verified
        email address.
      </p>
      <Button type="submit" className="justify-self-start" disabled={pending}>
        {pending ? "Creating…" : "Create invitation"}
      </Button>
      <Feedback state={state} />
      {state.inviteLink && <InviteLink value={state.inviteLink} />}
    </form>
  );
}

function InviteLink({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input
        aria-label="Invitation link"
        className="min-w-0 flex-1"
        readOnly
        value={value}
        onFocus={(event) => event.currentTarget.select()}
      />
      <Button
        type="button"
        variant="outline"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setCopied(true);
          } catch {
            setCopied(false);
          }
        }}
      >
        {copied ? "Copied" : "Copy link"}
      </Button>
    </div>
  );
}

export function MemberActions({
  slug,
  id,
  role,
  canChange,
}: {
  slug: string;
  id: string;
  role: Role;
  canChange: boolean;
}) {
  const [state, action, pending] = useActionState(updateBusinessMember.bind(null, slug), initial);
  if (!canChange) return <p className="text-sm text-muted-foreground">Last owner</p>;
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="memberId" value={id} />
      <div className="flex flex-wrap items-center gap-2">
        <select
          name="role"
          aria-label="Member role"
          defaultValue={role}
          className={`${selectClass} max-w-36`}
        >
          {Object.entries(roles).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <Button type="submit" name="intent" value="role" variant="outline" disabled={pending}>
          Save role
        </Button>
        <Button
          type="submit"
          name="intent"
          value="remove"
          variant="ghost"
          disabled={pending}
          onClick={(event) => {
            if (!window.confirm("Remove this member’s access to the workspace?"))
              event.preventDefault();
          }}
        >
          Remove
        </Button>
      </div>
      <Feedback state={state} />
    </form>
  );
}

export function RevokeInvite({ slug, id }: { slug: string; id: string }) {
  const [state, action, pending] = useActionState(
    revokeBusinessInvitation.bind(null, slug),
    initial,
  );
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="inviteId" value={id} />
      <Button type="submit" variant="outline" disabled={pending}>
        Revoke
      </Button>
      <Feedback state={state} />
    </form>
  );
}

const subscribeHash = (callback: () => void) => {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
};

export function AcceptInviteForm({ slug }: { slug: string }) {
  const token = useSyncExternalStore(
    subscribeHash,
    () => window.location.hash.slice(1),
    () => "",
  );
  const [state, action, pending] = useActionState(
    acceptBusinessInvitation.bind(null, slug),
    initial,
  );
  const valid = inviteToken.safeParse(token).success;
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="token" value={token} />
      {valid ? (
        <Button type="submit" disabled={pending}>
          {pending ? "Accepting…" : "Accept invitation"}
        </Button>
      ) : (
        <p className="text-sm text-muted-foreground">
          Open the complete link from your invitation.
        </p>
      )}
      <Feedback state={state} />
    </form>
  );
}
