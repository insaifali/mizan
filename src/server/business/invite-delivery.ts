import "server-only";

export function inviteLink(orgSlug: string, token: string) {
  const base = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  try {
    const url = new URL(`/b/${orgSlug}/invites/accept`, base);
    if (
      url.protocol !== "https:" &&
      !(url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname))
    )
      return null;
    url.hash = token;
    return url.href;
  } catch {
    return null;
  }
}

export async function deliverInvitation(email: string, link: string) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.BUSINESS_INVITE_FROM;
  if (!apiKey || !from) return "unconfigured";
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(6000),
      body: JSON.stringify({
        from,
        to: [email],
        subject: "Mizan Business workspace invitation",
        text: `You have been invited to a Mizan Business workspace. This invitation expires in 7 days. Sign in with this email address and open the link to accept.\n\n${link}`,
      }),
    });
    return response.ok ? "sent" : "failed";
  } catch {
    return "failed";
  }
}
