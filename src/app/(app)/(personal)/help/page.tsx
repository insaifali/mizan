import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ChevronDown } from "lucide-react";
import { TAX_PROFILES_PATH } from "@/lib/tax-profiles";

export const metadata: Metadata = { title: "Help" };

const topics = [
  {
    id: "entries",
    title: "Entries and Dashboard",
    href: "/entries",
    link: "Open Entries",
    questions: [
      {
        title: "How do I get started?",
        answer:
          "Check your active tax profile in Settings → Tax profiles. Then use + New to record income and expenses. Enter the date, category and a positive amount, and mark income as taxable if it belongs in the general income tax estimate. Use Entries to search, filter, edit or delete records. The Dashboard summarizes your recorded activity.",
      },
      {
        title: "Do Entries and Wealth update each other?",
        answer:
          "Entries tracks money coming in and going out. Wealth tracks what you own and owe today. Adding a salary entry does not update your bank balance in Wealth. For example, record your salary in Entries, then edit the existing bank asset to reflect your current balance. Use the whole balance and keep one asset per account to avoid counting it twice.",
      },
    ],
  },
  {
    id: "tax",
    title: "Tax estimates and payments",
    href: "/tax",
    link: "Open Tax",
    questions: [
      {
        title: "Why does Tax show two different estimates?",
        answer:
          "Tax on income to date uses taxable income recorded so far in the active tax year and applies the profile’s relief and brackets. Projected annual tax estimates the full year by extrapolating from recorded income. Expenses and entries marked non-taxable are excluded from the general income tax calculation.",
      },
      {
        title: "What does Expected annual income change?",
        answer:
          "Enter your expected taxable income for the entire year before personal relief, including what you have already earned. This temporary preview changes the projection, bracket breakdown and suggested set-aside. It leaves your entries and tax to date as they were. Select Clear override to return to the projection based on recorded income.",
      },
      {
        title: "How do I read the brackets and record tax paid?",
        answer:
          "Each band applies its rate to the income shown on that row. The effective rate is total estimated tax as a share of income before relief. The marginal rate shows the rate on the next amount of taxable income, so it can show the next band’s rate at an exact cutoff. Use Add payment to log tax you have already paid. The set-aside gauge compares logged payments with projected annual tax.",
      },
    ],
  },
  {
    id: "wealth",
    title: "Wealth, gold and silver",
    href: "/wealth",
    link: "Open Wealth",
    questions: [
      {
        title: "What should I enter in Wealth?",
        answer:
          "Use Add asset for your current cash, bank balances, investments, metals and other holdings. Select Include in zakatable wealth for any asset you want counted. Add liabilities separately and mark eligible amounts as Due within a year for Mizan to deduct them. Update balances when they change.",
      },
      {
        title: "How do I add 22k gold? Do I need a purchase date?",
        answer:
          "Add a Gold asset, enter its actual weight in grams, and set the karat to 22. In Metal prices, save the pure gold price per gram, with the date of the quote. Mizan adjusts the asset value using 22 ÷ 24 and shows the 22k equivalent price. The quote date belongs to the price. Assets have no purchase date field, and the annual zakat calculation uses the hawl start date in Zakat settings for your combined wealth.",
      },
    ],
  },
  {
    id: "zakat",
    title: "Zakat, nisab and hawl",
    href: "/zakat",
    link: "Open Zakat",
    questions: [
      {
        title: "Does Mizan calculate zakat on money?",
        answer:
          "Yes. With Annual wealth, add cash and bank balances in Wealth and include them in zakatable wealth. Check the Money assets line in Zakat. Nisab is the minimum threshold. Mizan needs the selected standard’s pure-metal price even if you only hold money, because it uses the price of 85 g of gold or 595 g of silver to value the threshold.",
      },
      {
        title: "Why is outstanding zakat zero when I am above nisab?",
        answer:
          "Wealth vs nisab measures how your net wealth compares with the threshold. Under Annual wealth, a new estimate becomes due after a hawl of 354 days when the conditions of your selected hawl rule are met. At day 334, for example, 20 days remain. When eligible, Mizan calculates 2.5% of net zakatable wealth. Outstanding includes unpaid balances from completed hawls and falls as you record payments.",
      },
      {
        title: "Which date should I enter, and can saving twice create two charges?",
        answer:
          "Use the actual start date of your current hawl if you already know it. With Continuous, Mizan can reset the hawl when it observes wealth below nisab. With Start and end, it checks the threshold at the endpoints. Mizan evaluates when you open Zakat using the balances and quotes available then. A completed period is kept in history, and a new start date must be on or after the end of the last completed period to avoid overlapping charges.",
      },
      {
        title: "Why is an unpaid amount in payment history?",
        answer:
          "History includes completed hawls with an amount due, even before you pay. Due is the saved estimate for that period and Paid is the amount you have logged. After paying, select Record payment on that row to enter a partial amount or record the full remaining balance. Saving your hawl settings does not record a payment.",
      },
      {
        title: "What changes if I choose On receipt?",
        answer:
          "On receipt shows a separate 2.5% estimate for each income entry through today, including income marked non-taxable for income tax. Annual wealth instead uses the holdings and liabilities in Wealth along with nisab and hawl.",
      },
    ],
  },
  {
    id: "settings",
    title: "Tax profiles and reports",
    href: TAX_PROFILES_PATH,
    link: "Open Tax profiles",
    questions: [
      {
        title: "How do I change the tax rules or use another currency?",
        answer:
          "In Settings → Tax profiles, review the source, validity dates and status of the preset. Duplicate it to edit your own copy, or create a profile with your country, currency, tax-year start, relief and brackets. Set the profile active to use its rules. If the profile currency differs from your account currency, use Expected annual income in the profile currency to preview tax. Mizan does not convert existing entries or payments.",
      },
      {
        title: "How do I export my records?",
        answer:
          "Open Reports from the sidebar or the top bar’s search menu. Choose the period for the Entries CSV and open the downloaded file in a spreadsheet. For a PDF, open the tax summary, choose Print and select Save as PDF.",
      },
    ],
  },
];

export default function HelpPage() {
  return (
    <div className="space-y-4 pt-5 sm:px-1 lg:px-2">
      <header className="pb-2">
        <h1 className="text-4xl leading-tight font-medium tracking-tight">How to use Mizan</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Learn what to enter, where to find your estimates, and when tax and zakat figures change.
        </p>
      </header>

      <nav aria-label="Help topics" className="flex flex-wrap gap-2">
        {topics.map(({ id, title }) => (
          <a
            key={id}
            href={`#${id}`}
            className="inline-flex min-h-11 items-center rounded-full border bg-panel-raised px-4 text-sm hover:text-foreground"
          >
            {title}
          </a>
        ))}
      </nav>

      {topics.map(({ id, title, href, link, questions }) => (
        <section
          key={id}
          id={id}
          aria-labelledby={`${id}-title`}
          className="panel scroll-mt-24 px-4 py-3 sm:px-5"
        >
          <header className="flex flex-wrap items-center justify-between gap-x-4 pb-2">
            <h2 id={`${id}-title`} className="text-xl font-medium">
              {title}
            </h2>
            <Link
              href={href}
              className="inline-flex min-h-11 items-center gap-2 text-sm underline underline-offset-4"
            >
              {link} <ArrowRight aria-hidden="true" size={18} strokeWidth={1.75} />
            </Link>
          </header>
          <div className="divide-y border-t">
            {questions.map((question) => (
              <details key={question.title} className="group">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 py-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
                  {question.title}
                  <ChevronDown
                    aria-hidden="true"
                    size={18}
                    strokeWidth={1.75}
                    className="shrink-0 group-open:rotate-180"
                  />
                </summary>
                <p className="max-w-prose pb-4 text-sm leading-relaxed text-muted-foreground">
                  {question.answer}
                </p>
              </details>
            ))}
          </div>
        </section>
      ))}

      <p className="pb-2 text-sm text-muted-foreground">
        Mizan provides planning estimates. Confirm tax figures with your tax authority or
        accountant, and zakat figures with a qualified scholar.
      </p>
    </div>
  );
}
