import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ChevronDown } from "lucide-react";
import { roles } from "@/lib/business/team";
import { requireMembership } from "@/server/auth";

export const metadata: Metadata = { title: "Business Help" };

const roleTasks = {
  OWNER:
    "Set up the company and team, record documents, and lock filed periods. Ask an Accountant to mark a period reviewed.",
  ACCOUNTANT:
    "Check the tax figures, send periods for review, mark them reviewed, and record the filing reference.",
  BOOKKEEPER:
    "Record and post documents, then send periods for review. Ask an Accountant to review and download the frozen figures.",
  VIEWER:
    "Read records and download reports or frozen schedules. Ask a team member with editing access to make changes.",
};

const topics = [
  {
    id: "setup",
    title: "Set up the company and team",
    links: [
      ["settings", "Settings"],
      ["settings/members", "Members"],
    ],
    steps: [
      [
        "Choose the workspace",
        "Use the switcher at the top of the sidebar to select your company. Each company has its own records and settings. If you have no company yet, choose Business during onboarding or select Add business in the switcher. Personal Entries, Wealth and Zakat belong to your Personal workspace and do not feed Business taxes.",
      ],
      [
        "Save the company profile",
        "As Owner, open Settings → Organisation profile. Set the legal name, Business sector, TIN, VAT number and registration settings as applicable. Set the VAT filing frequency for a VAT-registered company. Select Save settings.",
      ],
      [
        "Set up invitation email",
        "In Settings → Company email, select Company SMTP for a company mailbox or select Gmail or Google Workspace for Google mail. For company mail, enter the outgoing server, SMTP username, port and encryption, and SMTP password from your provider. For Google, use an app password. Select Save email settings. Each company saves its own settings.",
      ],
      [
        "Invite a member",
        "As Owner, open Settings → Members. Enter their email, choose a role, and select Create invitation. Copy the link if you need to share it manually. Mizan also attempts to email the link when company mail is configured. Check the message on the form for the delivery result.",
      ],
      [
        "Accept an invitation",
        "Open the link and use the exact email address your Owner invited. If you are new to Mizan, set and confirm a password and complete email verification if prompted. If you already have an account for that address, sign in with it. Once accepted, Mizan opens the company Dashboard.",
      ],
    ],
  },
  {
    id: "records",
    title: "Record day-to-day business",
    links: [
      ["customers", "Customers"],
      ["suppliers", "Suppliers"],
      ["sales", "Sales"],
      ["purchases", "Purchases"],
      ["expenses", "Expenses"],
      ["assets", "Assets"],
    ],
    steps: [
      [
        "Set up contacts",
        "Add people or companies you bill under Customers. Add vendors under Suppliers so you can select them when you record a purchase.",
      ],
      [
        "Record a sale",
        "Open Sales → New invoice. Choose the customer and invoice date, enter the items and their VAT treatment, then select Save draft. Open the draft with View, check the totals, and select Post document so eligible amounts feed the tax schedules.",
      ],
      [
        "Record a purchase or expense",
        "Use Purchases for supplier bills, including eligible input VAT. Check the invoice date, tax amounts and claimability against the bill. Use Expenses to record operating costs. Save, check and post each document. Record the cost once so it is not duplicated in the books.",
      ],
      [
        "Correct a document or attach proof",
        "Edit a draft directly. For a posted sale or purchase, use a credit or debit note or void the document where the register allows it. To keep supporting evidence, use View → Attachments → Upload attachment when storage is configured. Keep a copy of the source invoice or receipt.",
      ],
      [
        "Record assets separately",
        "In Assets → Record a fixed asset, enter the cost and date first used. Leave both disposal fields empty while the asset is in use. When you dispose of it, edit the asset and enter both the disposal date and proceeds. Check the capital allowance schedule for the selected year.",
      ],
    ],
  },
  {
    id: "taxes",
    title: "Check what feeds each tax",
    links: [
      ["tax/vat", "VAT"],
      ["tax/sscl", "SSCL"],
      ["payments", "Payments & WHT"],
      ["tax/cit", "CIT"],
    ],
    steps: [
      [
        "VAT · Value Added Tax",
        "Open Tax centre → VAT, choose the year and open the monthly or quarterly period. Review output VAT from posted sales and eligible input VAT from posted purchases. If a document is missing, check its status, date, VAT treatment and claimability.",
      ],
      [
        "SSCL · Social Security Contribution Levy",
        "Open Tax centre → SSCL and choose the period. Check that SSCL registration is set in Settings and review how posted turnover is classified in the schedule.",
      ],
      [
        "WHT/AIT · Withholding tax or Advance Income Tax",
        "In Payments & WHT, use Record a supplier payment when your company withheld tax from a supplier. Record a certificate you received when someone withheld tax from your company. Use Record a remittance to IRD after paying withheld tax to the Inland Revenue Department. Received certificates can feed the CIT credit for the relevant year.",
      ],
      [
        "CIT · Corporate Income Tax",
        "Open Tax centre → CIT and choose the year of assessment. Under Choose the profit source, review the profit based on the books or enter audited profit. Record any applicable adjustments and instalments paid to IRD. Under Estimated tax and credits, check taxable income, tax before credits, withholding certificates, instalments and the balance payable.",
      ],
    ],
  },
  {
    id: "filing",
    title: "Review, file and lock a period",
    links: [
      ["tax", "Tax centre"],
      ["payments", "Payments & WHT"],
    ],
    steps: [
      [
        "Send for review · Bookkeeper or Accountant",
        "Choose the tax and period, then select Open period workflow. For WHT, start from Payments & WHT. Check the dates, totals and source documents, then select Send for review. The period moves from Open to In review.",
      ],
      [
        "Mark reviewed · Accountant",
        "Open the same period workflow and check the figures. Select Mark reviewed to freeze a copy of the figures and supporting schedule. Download frozen CSV appears after review for Owners, Accountants and Viewers.",
      ],
      [
        "Record filing · Owner or Accountant",
        "File the return with the Inland Revenue Department outside Mizan. Back in the period workflow, enter the IRD filing reference and select Record filing.",
      ],
      [
        "Lock period · Owner",
        "Once the period shows Filed, select Lock period to close it to further changes. Before locking, an Owner can use Reopen period where available and provide a reason if the figures need correction.",
      ],
    ],
  },
  {
    id: "follow-up",
    title: "Track deadlines, export and follow up",
    links: [
      ["dashboard", "Dashboard"],
      ["calendar", "Calendar"],
      ["reports", "Reports"],
      ["audit", "Audit"],
    ],
    steps: [
      [
        "Check deadlines",
        "Use Dashboard for a summary and Calendar to check the current month or move back and forward. Switch between List view and Month view. Owners and Accountants can use Mark paid to update the calendar. Record the amount paid separately in the relevant tax area when it provides a payment form.",
      ],
      [
        "Export and keep a record",
        "In Reports, Owners, Accountants and Viewers can select the relevant period and download the available CSVs or open the CIT computation. Use the frozen export from the period workflow for the figures saved at review. Use Audit to see who changed records and when.",
      ],
      [
        "Manage organisation data",
        "Owners can open Settings → Data & privacy → Manage organisation data for organisation data controls.",
      ],
    ],
  },
];

const questions = [
  [
    "Why is a button missing?",
    "Check your role above and the record’s status. For example, an Owner can lock a filed period but only an Accountant sees Mark reviewed on a period that is In review.",
  ],
  [
    "Why is the amount zero or missing?",
    "Check the selected company, period and registration first. For VAT and SSCL, check that the relevant documents are posted and correctly classified. A reviewed period shows its saved figures. A needs-verification notice means Mizan is missing a verified rule for part of the calculation, so check with your accountant before filing.",
  ],
  [
    "Does a saved tax estimate mean I have filed or paid?",
    "File the return and make the payment through the appropriate external channels. Record the filing reference and applicable payment amounts in Mizan to update your records.",
  ],
  [
    "What if an invitation email never arrives?",
    "Ask the Owner to check the address and the Company email settings, then share the copied invitation link directly. If the link has expired or was revoked, ask the Owner for a new invitation.",
  ],
];

export default async function BusinessHelpPage({ params }: PageProps<"/b/[orgSlug]/help">) {
  const { orgSlug } = await params;
  const { organisation, role } = await requireMembership(orgSlug);
  const base = `/b/${organisation.slug}`;

  return (
    <div className="space-y-4 pt-5 sm:px-2">
      <header className="space-y-2">
        <h1 className="text-4xl font-medium tracking-tight">How to use Mizan Business</h1>
        <p className="text-sm text-muted-foreground">
          Set up your team, record your day-to-day business, and take a tax period from open to
          filed.
        </p>
      </header>

      <nav aria-label="Help topics" className="flex flex-wrap gap-2">
        {[
          { id: "access", title: "Roles and access" },
          ...topics,
          { id: "questions", title: "Common questions" },
        ].map(({ id, title }) => (
          <a
            key={id}
            href={`#${id}`}
            className="inline-flex min-h-11 items-center rounded-full border bg-panel-raised px-4 text-sm hover:text-foreground"
          >
            {title}
          </a>
        ))}
      </nav>

      <section id="access" aria-labelledby="access-title" className="panel scroll-mt-28 p-5">
        <h2 id="access-title" className="text-xl font-medium">
          Roles and access
        </h2>
        <p className="mt-2 text-sm">
          Your role in {organisation.legalName} is <strong>{roles[role]}</strong>.
        </p>
        <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
          {Object.entries(roleTasks).map(([key, task]) => (
            <div key={key}>
              <dt className="font-medium">{roles[key as keyof typeof roles]}</dt>
              <dd className="mt-1 text-muted-foreground">{task}</dd>
            </div>
          ))}
        </dl>
      </section>

      {topics.map(({ id, title, links, steps }) => (
        <section
          key={id}
          id={id}
          aria-labelledby={`${id}-title`}
          className="panel scroll-mt-28 space-y-3 p-5"
        >
          <h2 id={`${id}-title`} className="text-xl font-medium">
            {title}
          </h2>
          <ol className="list-decimal space-y-3 pl-5 text-sm">
            {steps.map(([label, detail]) => (
              <li key={label} className="pl-1">
                <h3 className="font-medium">{label}</h3>
                <p className="mt-1 max-w-prose leading-relaxed text-muted-foreground">{detail}</p>
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap gap-x-5 border-t">
            {links.map(([path, label]) => (
              <Link
                key={path}
                href={`${base}/${path}`}
                className="inline-flex min-h-11 items-center gap-2 text-sm underline underline-offset-4"
              >
                {label} <ArrowRight aria-hidden="true" size={18} strokeWidth={1.75} />
              </Link>
            ))}
          </div>
        </section>
      ))}

      <section id="questions" aria-labelledby="questions-title" className="panel scroll-mt-28 p-5">
        <h2 id="questions-title" className="mb-3 text-xl font-medium">
          Common questions
        </h2>
        <div className="divide-y border-t">
          {questions.map(([question, answer]) => (
            <details key={question} className="group">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 py-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
                {question}
                <ChevronDown
                  aria-hidden="true"
                  size={18}
                  strokeWidth={1.75}
                  className="shrink-0 group-open:rotate-180"
                />
              </summary>
              <p className="max-w-prose pb-4 text-sm leading-relaxed text-muted-foreground">
                {answer}
              </p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
