<div align="center">

# Mizan

**Personal income tax and zakat tracker**

Record income and expenses, estimate your annual tax, and track zakat on your wealth.

![Next.js 16](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs)
![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=000)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=fff)
![Tailwind CSS 4](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=fff)
![Prisma 7](https://img.shields.io/badge/Prisma-7-2D3748?logo=prisma)

[Features](#features) · [Screenshots](#screenshots) · [Getting started](#getting-started) · [Testing](#testing)

</div>

## Features

- **Dashboard** shows monthly and yearly activity, plus tax and zakat status.
- **Entries** lets you log income and expenses, mark income as taxable, and search or filter your records.
- **Tax** estimates liability on income to date and for the full year. View the bracket breakdown, try an expected annual income, and record tax already paid.
- **Tax profiles** let you use a Sri Lanka preset for YA 2025/26 or 2026/27, duplicate a preset, or create your own with a currency, tax-year start, relief, and brackets.
- **Wealth** tracks cash, bank balances, investments, gold by karat, silver by purity, and liabilities. You enter the metal prices used in the estimate.
- **Zakat** tracks the gold or silver nisab, hawl progress, and outstanding amounts and payments. You can choose annual wealth or an on-receipt income estimate.
- **Reports** exports entries to CSV and opens a printable yearly tax summary you can save as PDF.
- **Help** explains how the pages connect and answers common questions about tax projections, 22k gold, and zakat payments. It’s available in the sidebar and from the book icon on mobile.

## Screenshots

These screenshots use a demo account with sample data.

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

| Variable                            | Value                                                     |
| ----------------------------------- | --------------------------------------------------------- |
| `DATABASE_URL`                      | Pooled PostgreSQL connection string from Neon **Connect** |
| `DIRECT_URL`                        | Direct PostgreSQL connection string for migrations        |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Publishable key from your Clerk application               |
| `CLERK_SECRET_KEY`                  | Secret key from the same Clerk application                |
| `NEXT_PUBLIC_CLERK_SIGN_IN_URL`     | `/sign-in`                                                |
| `NEXT_PUBLIC_CLERK_SIGN_UP_URL`     | `/sign-up`                                                |
| `NEXT_PUBLIC_APP_URL`               | `http://localhost:3000` for local development             |

Keep `.env.local` out of Git. Restart the dev server after changing it.

### 3. Set up the database and run Mizan

```bash
npm run db:migrate
npm run db:seed
npm run dev
```

Open [localhost:3000](http://localhost:3000), create an account, and choose your active tax profile under **Settings → Tax profiles**.

### Business settings and invitations

- Set `BUSINESS_ENCRYPTION_KEY` to 32 random bytes represented as 64 hex characters. Generate a key with `openssl rand -hex 32`, keep it in your secret store, and use the same key across deployments that share the database.
- To send workspace invitations by email, set `RESEND_API_KEY` and `BUSINESS_INVITE_FROM` using a verified sending domain. Set `NEXT_PUBLIC_APP_URL` to the URL recipients use to reach Mizan. When email delivery is unavailable, the owner can copy the single-use link and send it directly.
- To rotate the key, move the old value to `BUSINESS_ENCRYPTION_PREVIOUS_KEY` and set the new active key. An owner can save each organisation’s Settings to re-encrypt its saved identifiers. Keep the previous key until you verify every organisation’s identifiers decrypt with the new key alone. Retain the old key securely while older database backups still need it.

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
| Checks                  | Vitest, ESLint, Prettier                                 |

## Project structure

| Path               | What’s inside                                           |
| ------------------ | ------------------------------------------------------- |
| `src/app/(app)/`   | Signed-in pages, including the in-app Help guide        |
| `src/components/`  | Shared UI and feature components                        |
| `src/server/`      | Server actions and queries scoped to the signed-in user |
| `src/lib/engines/` | Tax and zakat calculations and their tests              |
| `prisma/`          | Database schema, migrations, and seed data              |
| `docs/`            | Screenshots and design reference                        |

## Testing

```bash
npm test
npm run typecheck
npm run lint
npm run build
npm start
```

The tests cover progressive tax, projections, metal purity, nisab, and hawl rules. Before deploying, sign in with a test account, add an entry, check the Tax and Zakat pages, and open an exported CSV.

## Disclaimer

Mizan provides estimates for personal planning. Confirm tax figures with your tax authority or a qualified accountant, and zakat figures with a qualified scholar.

## License

ISC © [Saif Ali](https://github.com/insaifali)
