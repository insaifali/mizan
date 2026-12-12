<div align="center">

# Mizan

**Personal tax, zakat, and business compliance workspaces**

Track personal income, tax, and zakat. Manage business records and Sri Lankan tax compliance in a separate workspace.

![Next.js 16](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs)
![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=000)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=fff)
![Tailwind CSS 4](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=fff)
![Prisma 7](https://img.shields.io/badge/Prisma-7-2D3748?logo=prisma)

[Features](#features) · [Screenshots](#screenshots) · [Getting started](#getting-started) · [Testing](#testing) · [Releasing](#releasing)

</div>

## Features

### Personal workspace

- **Dashboard** shows monthly and yearly activity, plus tax and zakat status.
- **Entries** lets you log income and expenses, mark income as taxable, and search or filter your records.
- **Tax** estimates liability on income to date and for the full year. View the bracket breakdown, try an expected annual income, and record tax already paid.
- **Tax profiles** let you use a Sri Lanka preset for YA 2025/26 or 2026/27, duplicate a preset, or create your own with a currency, tax-year start, relief, and brackets.
- **Wealth** tracks cash, bank balances, investments, gold by karat, silver by purity, and liabilities. You enter the metal prices used in the estimate.
- **Zakat** tracks the gold or silver nisab, hawl progress, and outstanding amounts and payments. You can choose annual wealth or an on-receipt income estimate.
- **Reports** exports entries to CSV and opens a printable yearly tax summary you can save as PDF.
- **Help** explains how the pages connect and answers common questions about tax projections, 22k gold, and zakat payments. It’s available in the sidebar and from the book icon on mobile.

### Business workspace

- Record customers, suppliers, sales, purchases, expenses, withholding, fixed assets, and tax payments.
- Use the **Tax centre** for VAT, SSCL, withholding, and corporate income tax. Calculations use verified rules, and rules that still need verification are flagged.
- Send a period for an Accountant’s review, freeze the figures, record the filing acknowledgement, and lock the period.
- Use **Calendar** to track deadlines and **Reports** to download schedules, registers, and printable computations.
- Invite members with roles, configure company SMTP, review **Audit** activity, and attach documents when private storage is configured.
- Owners can download an organisation ZIP and request deletion from **Settings → Manage organisation data**.

## Screenshots

These personal workspace screenshots use a demo account with sample data.

![Mizan dashboard with monthly income and expense bars, zakat gauge, and tax set-aside progress](docs/screenshots/dashboard.png)

| Tax                                                                                                                                  | Zakat                                                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| [![Tax page with the annual projection, bracket breakdown, and set-aside gauge](docs/screenshots/tax.png)](docs/screenshots/tax.png) | [![Zakat page with hawl progress, nisab gauge, and zakatable wealth breakdown](docs/screenshots/zakat.png)](docs/screenshots/zakat.png) |

| Entries                                                                                                                   | Wealth                                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| [![Entries page with filters and income and expense records](docs/screenshots/entries.png)](docs/screenshots/entries.png) | [![Wealth page with cash, bank balances, 22k gold, and metal quotes](docs/screenshots/wealth.png)](docs/screenshots/wealth.png) |

[![Help page with a list of topics and an expanded answer about Entries and Wealth](docs/screenshots/help.png)](docs/screenshots/help.png)

## Getting started

You’ll need Git, Node.js 24 LTS (minimum 22.18), a PostgreSQL database such as Neon, and a Clerk application for sign-in.

### 1. Clone and install

```bash
git clone https://github.com/insaifali/mizan.git
cd mizan
npm ci
```

### 2. Configure your environment

```bash
# macOS or Linux
cp .env.example .env.local
```

On Windows PowerShell, use `Copy-Item .env.example .env.local`.

| Variable                                          | Value                                                     |
| ------------------------------------------------- | --------------------------------------------------------- |
| `DATABASE_URL`                                    | Pooled PostgreSQL connection string from Neon **Connect** |
| `DIRECT_URL`                                      | Direct PostgreSQL connection string for migrations        |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`               | Publishable key from your Clerk application               |
| `CLERK_SECRET_KEY`                                | Secret key from the same Clerk application                |
| `NEXT_PUBLIC_CLERK_SIGN_IN_URL`                   | `/sign-in`                                                |
| `NEXT_PUBLIC_CLERK_SIGN_UP_URL`                   | `/sign-up`                                                |
| `NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL` | `/start`                                                  |
| `NEXT_PUBLIC_CLERK_SIGN_UP_FORCE_REDIRECT_URL`    | `/onboarding`                                             |
| `NEXT_PUBLIC_APP_URL`                             | `http://localhost:3000` for local development             |

Keep `.env.local` out of Git. Restart the dev server after changing it.

### 3. Set up the database and run Mizan

```bash
npx prisma migrate deploy
npm run db:seed
npm run db:seed:business
npm run dev
```

Open [localhost:3000](http://localhost:3000) and create an account. On **Choose a workspace**, select **Personal** or **Business**. In Personal, go to **Settings → Tax profiles** to choose a profile. In Business, enter the company details to create a workspace as its Owner. Use the workspace switcher to add a workspace or move between those you can access.

### Business configuration

| Variable or setting                                                                                                | Purpose                                                                                                                                                                                                                           |
| ------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `BUSINESS_ENCRYPTION_KEY`                                                                                          | Encrypts business tax identifiers and SMTP passwords. Generate 32 random bytes in hex with `openssl rand -hex 32`. Keep the value stable for deployments sharing a database.                                                      |
| `BUSINESS_ENCRYPTION_PREVIOUS_KEY`                                                                                 | Temporarily allows existing encrypted records to be read during key rotation. Verify current records and retained backups before retiring a key.                                                                                  |
| **Settings → Company email**                                                                                       | Each Owner sets their company's outgoing SMTP host, port, sender, and credentials. Google mail uses an app password. Mizan also supplies a copyable invitation link. Set `NEXT_PUBLIC_APP_URL` to the address invitees can reach. |
| `CRON_SECRET`                                                                                                      | Authenticates the daily compliance and privacy jobs. Use a random server-side secret.                                                                                                                                             |
| `ATTACHMENT_R2_ENDPOINT`, `ATTACHMENT_R2_BUCKET`, `ATTACHMENT_R2_ACCESS_KEY_ID`, `ATTACHMENT_R2_SECRET_ACCESS_KEY` | Optional private Cloudflare R2 storage. Allow browser PUT from the app origin and expire unfinished `pending/` objects.                                                                                                           |
| `BUSINESS_RETENTION_STATUS`, `BUSINESS_RETENTION_DAYS`, `BUSINESS_PURGE_DATABASE_URL`                              | Retention status defaults to `NEEDS_VERIFICATION`. Enable permanent deletion only after approving a retention policy and setting up a dedicated maintenance database role.                                                        |

Calendar emails use company SMTP when configured. Check the private bucket and scheduled jobs in the deployment before relying on those features. [Cloudflare R2 CORS setup](https://developers.cloudflare.com/r2/buckets/cors/)

## How the estimates work

**Income tax.** Mizan uses the dates and brackets from your active profile. It takes recorded taxable income, subtracts personal relief down to a minimum of zero, and taxes each bracket’s share at its own rate. It projects annual income from your pace so far. Enter **Expected annual income** to preview a different full-year amount without changing your recorded entries.

**Annual wealth zakat.** Mizan separately tracks balances you enter in Wealth. It totals included assets, adjusts metal values for purity, and subtracts liabilities marked due within a year. Nisab is the value of 85 g of pure gold or 595 g of pure silver using your saved price. When the 354-day hawl qualifies under your chosen rule, Mizan estimates 2.5% of net zakatable wealth. The **On receipt** method instead estimates 2.5% on each recorded income entry.

## Tech stack

| Area                    | Technology                                               |
| ----------------------- | -------------------------------------------------------- |
| Framework               | Next.js 16 App Router, React 19, TypeScript              |
| Interface               | Tailwind CSS 4, shadcn/ui, Lucide, Recharts, next-themes |
| Data and authentication | PostgreSQL, Prisma 7, Clerk                              |
| Forms and calculations  | React Hook Form, Zod, decimal.js                         |
| Checks                  | Vitest, Playwright, ESLint, Prettier                     |

## Project structure

| Path               | What’s inside                                           |
| ------------------ | ------------------------------------------------------- |
| `src/app/(app)/`   | Signed-in pages, including the in-app Help guide        |
| `src/components/`  | Shared UI and feature components                        |
| `src/server/`      | Server actions and queries scoped to the signed-in user |
| `src/lib/engines/` | Personal and business calculation engines and tests     |
| `prisma/`          | Database schema, migrations, and seed data              |
| `docs/`            | Screenshots and design reference                        |

## Testing

```bash
npm test
npm run typecheck
npm run lint
npm run build
```

The browser suite uses a local server backed by a disposable, migrated and seeded database. Use a Clerk development instance with email/password sign-up and email verification codes enabled. The suite creates synthetic users and workspace records in that test environment.

```bash
npx playwright install chromium
E2E_BASE_URL=http://localhost:3000 npm run test:e2e
```

The suite covers business onboarding, invitations, VAT review and locking, workspace isolation, and personal entries and export. To use installed Chrome, set `E2E_BROWSER_CHANNEL=chrome`. [Clerk Playwright setup](https://clerk.com/docs/guides/development/testing/playwright/overview)

## Releasing

1. **Merge the tested PR.** Keep the release deployment gated until the database steps and smoke test succeed.
2. **Back up the production database.** Verify the restore point and keep the keys needed to read encrypted records.
3. **Apply migrations** using the production direct connection in a secured release environment.

   ```bash
   npx prisma migrate deploy
   ```

4. **Seed the reference data** after migration. The personal seed supplies default profiles and categories. The business seed adds versioned rules.

   ```bash
   npm run db:seed
   npm run db:seed:business
   ```

5. **Smoke-test both workspaces.** In Personal, check sign-in, entry totals, Tax, Zakat, and CSV export. In Business, check access isolation, a verified tax period, a frozen report, and organisation export. Where configured, check SMTP, R2 and the scheduled jobs. Compare one anonymised month against your accountant’s figures before using business estimates for filing.

## Disclaimer

Mizan provides estimates for personal planning and business review. Confirm tax figures with your tax authority or a qualified accountant, and zakat figures with a qualified scholar.

## License

ISC © [Saif Ali](https://github.com/insaifali)
