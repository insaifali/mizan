"use client";

import { SignIn, useAuth, useClerk } from "@clerk/nextjs";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { InvitePasswordSetup } from "./invite-password-setup";
import { Button } from "@/components/ui/button";
import { inviteToken, type BusinessFormState } from "@/lib/business/team";
import { acceptBusinessInvitation, inspectBusinessInvitation } from "@/server/business/members";

type Invite = { token: string; email: string; business: string };

export function JoinInvitation({ slug, signIn }: { slug: string; signIn: boolean }) {
  const path = `/b/${slug}/invites/accept`;
  const storageKey = `mizan.invite:${slug}`;
  const { isLoaded, isSignedIn } = useAuth();
  const clerk = useClerk();
  const [invitation, setInvitation] = useState<Invite | null>();
  const attempt = useRef("");
  const [state, accept, pending] = useActionState<BusinessFormState, FormData>(
    async (previous, form) => {
      const result = await acceptBusinessInvitation(slug, previous, form);
      if (result.destination) {
        try {
          sessionStorage.removeItem(storageKey);
        } catch {
          /* The server has already used the token. */
        }
        window.location.replace(result.destination);
      }
      return result;
    },
    {},
  );

  useEffect(() => {
    let active = true;
    async function load() {
      const fragment = window.location.hash.slice(1);
      let token = inviteToken.safeParse(fragment).success ? fragment : "";
      try {
        if (token) {
          sessionStorage.setItem(storageKey, token);
          window.history.replaceState(
            window.history.state,
            "",
            window.location.pathname + window.location.search,
          );
        } else {
          token = sessionStorage.getItem(storageKey) ?? "";
        }
      } catch {
        // A signed-in recipient can still accept directly from the original link.
      }
      const form = new FormData();
      form.set("token", token);
      const details = inviteToken.safeParse(token).success
        ? await inspectBusinessInvitation(slug, form)
        : null;
      if (active) setInvitation(details ? { ...details, token } : null);
    }
    load().catch(() => {
      if (active) setInvitation(null);
    });
    return () => {
      active = false;
    };
  }, [slug, storageKey]);

  useEffect(() => {
    if (!isSignedIn || !invitation || attempt.current === invitation.token) return;
    attempt.current = invitation.token;
    const form = new FormData();
    form.set("token", invitation.token);
    startTransition(() => accept(form));
  }, [accept, invitation, isSignedIn]);

  if (!isLoaded || invitation === undefined)
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Checking your invitation…
      </p>
    );

  if (!invitation)
    return (
      <section className="panel p-5">
        <h1 className="text-2xl font-medium">Invitation unavailable</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Open the complete link from your email. If the invitation has expired or was already used,
          ask the workspace owner for help.
        </p>
      </section>
    );

  return (
    <div className="space-y-4">
      <header className="panel space-y-2 p-5">
        <h1 className="text-2xl font-medium">Join {invitation.business}</h1>
        <p className="text-sm text-muted-foreground">
          {isSignedIn
            ? "Confirming your verified email and joining the workspace."
            : signIn
              ? "Sign in using the email address that received this invitation."
              : "Your workspace account is ready to activate. Confirm the email your owner provided, then set your password."}
        </p>
      </header>
      {isSignedIn ? (
        <form action={accept} className="panel space-y-3 p-5">
          <input type="hidden" name="token" value={invitation.token} />
          {state.error ? (
            <>
              <p role="alert" className="text-sm text-danger">
                {state.error}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" disabled={pending}>
                  Try again
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => clerk.signOut({ redirectUrl: `${path}?mode=sign-in` })}
                >
                  Switch account
                </Button>
              </div>
            </>
          ) : (
            <p role="status">Opening your business dashboard…</p>
          )}
        </form>
      ) : (
        <div className="flex justify-center">
          {signIn ? (
            <SignIn
              routing="hash"
              initialValues={{ emailAddress: invitation.email }}
              forceRedirectUrl={path}
              signUpUrl={path}
              signUpForceRedirectUrl={path}
            />
          ) : (
            <InvitePasswordSetup key={invitation.token} email={invitation.email} path={path} />
          )}
        </div>
      )}
    </div>
  );
}
