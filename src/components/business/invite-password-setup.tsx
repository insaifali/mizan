"use client";

import { useSignUp } from "@clerk/nextjs";
import Link from "next/link";
import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function InvitePasswordSetup({ email, path }: { email: string; path: string }) {
  const id = useId();
  const { signUp, fetchStatus } = useSignUp();
  const [step, setStep] = useState<"email" | "password" | "verify">("email");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = busy || fetchStatus === "fetching";

  async function finish() {
    const { error: problem } = await signUp.finalize({
      navigate: ({ session, decorateUrl }) => {
        window.location.assign(decorateUrl(session?.currentTask ? `${path}?mode=sign-in` : path));
      },
    });
    if (problem) setError(problem.message ?? "Could not finish setup. Try signing in.");
  }

  async function sendCode() {
    const { error: problem } = await signUp.verifications.sendEmailCode();
    if (problem) setError(problem.message ?? "Could not send a verification code. Try again.");
    else setStep("verify");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    setError("");
    if (step === "email") {
      if (String(data.get("email")).trim().toLowerCase() === email) setStep("password");
      else setError("Use the email address that received this invitation.");
      return;
    }
    setBusy(true);
    try {
      if (step === "password") {
        if (data.get("password") !== data.get("confirmation")) {
          setError("The passwords do not match.");
          return;
        }
        const { error: problem } = await signUp.password({
          emailAddress: email,
          password: String(data.get("password")),
        });
        if (problem) {
          setError(
            problem.message ??
              "Could not set the password. If you already have an account, sign in.",
          );
          return;
        }
        form.reset();
        if (signUp.status === "complete") await finish();
        else await sendCode();
      } else {
        const { error: problem } = await signUp.verifications.verifyEmailCode({
          code: String(data.get("code")).trim(),
        });
        if (problem) setError(problem.message ?? "The verification code could not be confirmed.");
        else if (signUp.status === "complete") await finish();
        else setError("Clerk needs additional account setup. Use the sign-in page to continue.");
      }
    } catch {
      setError("Account setup could not be completed. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="panel w-full space-y-4 p-5" onSubmit={submit}>
      {step === "email" ? (
        <label className="grid gap-2">
          Invited email
          <Input type="email" name="email" autoComplete="email" defaultValue={email} required />
        </label>
      ) : step === "password" ? (
        <>
          <p className="text-sm text-muted-foreground">Setting up {email}</p>
          <label className="grid gap-2">
            Choose a password
            <Input type="password" name="password" autoComplete="new-password" required />
          </label>
          <label className="grid gap-2">
            Confirm password
            <Input type="password" name="confirmation" autoComplete="new-password" required />
          </label>
        </>
      ) : (
        <label className="grid gap-2" htmlFor={id}>
          Verification code sent to {email}
          <Input id={id} name="code" autoComplete="one-time-code" inputMode="numeric" required />
        </label>
      )}
      <div id="clerk-captcha" />
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <Button disabled={pending} type="submit">
        {step === "email" ? "Next" : step === "password" ? "Set password" : "Verify and join"}
      </Button>
      <Link className="block text-sm underline" href={`${path}?mode=sign-in`}>
        Already have a Mizan account? Sign in
      </Link>
    </form>
  );
}
