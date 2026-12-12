import type { Metadata } from "next";

export const metadata: Metadata = { title: "Sub-processors" };

const providers = [
  [
    "Application hosting",
    "Vercel on the reference deployment",
    "Runs the application and scheduled jobs.",
  ],
  ["Database", "Neon on the reference deployment", "Stores workspace records and audit history."],
  ["Identity", "Clerk", "Authenticates accounts and manages sessions."],
  [
    "Business email",
    "SMTP provider configured by the company",
    "Delivers invitations and deadline reminders when configured.",
  ],
  ["Attachment storage", "Cloudflare R2 when configured", "Stores private business attachments."],
];

export default function SubProcessors() {
  return (
    <>
      <h1 className="text-3xl font-medium">Sub-processors</h1>
      <p>
        This list describes the reference configuration. The deployment operator should confirm the
        providers in use, processing locations and any transfer safeguards for its deployment.
      </p>
      <ul className="divide-y">
        {providers.map(([service, provider, purpose]) => (
          <li className="space-y-1 py-3" key={service}>
            <h2 className="font-semibold">{service}</h2>
            <p>{provider}</p>
            <p className="text-muted-foreground">{purpose}</p>
          </li>
        ))}
      </ul>
    </>
  );
}
