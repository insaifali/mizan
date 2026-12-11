# Mizan — Personal Income Tax & Zakat Tracker

> **Mizan** (ميزان, "balance") is a working name. Rename it anywhere you like.

A web app where you record your income and expenses each day. It works out your **estimated income tax** using tax rules **you can set for any country**, and your **zakat** based on nisab and hawl. It runs on your computer first so you can test it fully. Hosting comes later.

This file has two jobs:

1. **System reference.** What the app does, how it is built and how every calculation works (sections 1–8).
2. **Beginner build guide.** Every step from an empty computer to a tested app, with prompts to paste into Claude in VS Code (sections 9–12).

Keep this file in the root of the repository. Claude in VS Code reads it, so it always knows how the system is meant to work.

> **Starter project:** this repo began from the Mizan starter zip, which already contains the configuration, database schema, seed data, design tokens and the tested tax and zakat engines. Section 9 explains how to use it. The prompts to give Claude are in `docs/PROMPTS.md`.

---

## Table of contents

1. [What the system does](#1-what-the-system-does)
2. [Accuracy: what "100% accurate" really means here](#2-accuracy-what-100-accurate-really-means-here)
3. [Tech stack](#3-tech-stack)
4. [Architecture](#4-architecture)
5. [Database design](#5-database-design)
6. [Tax engine — how tax is calculated](#6-tax-engine--how-tax-is-calculated)
7. [Zakat engine — how zakat is calculated](#7-zakat-engine--how-zakat-is-calculated)
8. [Design system — "Warm Dark Glass"](#8-design-system--warm-dark-glass)
9. [Step-by-step build guide (beginner)](#9-step-by-step-build-guide-beginner)
10. [Testing before hosting](#10-testing-before-hosting)
11. [Git & GitHub workflow](#11-git--github-workflow)
12. [Hosting (later)](#12-hosting-later)
13. [Glossary](#13-glossary)

---

## 1. What the system does

| Feature | Description |
|---|---|
| **Daily entries** | Add income or expenses with date, amount, category, a note and whether the entry is taxable. Edit, delete, filter and search them. |
| **Tax profiles** | Each country or year has its own *tax profile*: currency, start of the tax year, tax-free relief and brackets. Built-in presets are included, and users can **create, copy and edit** their own. |
| **Tax estimate** | Shows tax on income so far, tax projected for the full year, a breakdown for each bracket, and a suggested amount to set aside each month. |
| **Wealth tracker** | Cash, bank balances, gold and silver (in grams), investments, business stock, money owed to you, and debts. |
| **Zakat** | Nisab check (gold or silver standard), hawl tracking, the amount due, and a history of payments. |
| **Dashboard** | Income and expenses this month and this year, tax set-aside progress, zakat status and charts. |
| **Reports** | CSV and PDF export of transactions and a yearly tax summary. |
| **Accounts** | Every user signs in and sees only their own data. |
| **Responsive** | Works on phones, tablets and desktops, with light and dark mode. |

---

## 2. Accuracy: what "100% accurate" really means here

No software can promise 100% accuracy on tax or zakat by itself, because **the results are only as correct as the rules you put in**. Tax laws change through budgets and amendments, and zakat has valid differences of scholarly opinion. This system therefore gets to "accurate and legitimate" in four ways:

1. **The calculation is exact.**
   - All money uses `decimal.js` in code and `NUMERIC(14,2)` in the database, never JavaScript floats. Floats give errors like `0.1 + 0.2 = 0.30000000000000004`.
   - The engines are pure functions covered by unit tests built from worked examples in official sources.
2. **The rules can be traced to a source.**
   - Every tax profile stores a `sourceUrl`, a `status` (`ENACTED`, `PROPOSED` or `CUSTOM`) and the dates it is valid for.
   - The screen always shows which profile was used and where its rules come from.
3. **The user stays in control.**
   - Users can edit their profile when the law changes, or build one for any country.
   - Zakat settings let them pick the nisab standard, the method and the hawl rule that match their scholar's opinion.
4. **The app is honest in the interface.**
   - Results are labelled *estimate*.
   - A short notice says this is a planning tool, and that final figures should be confirmed with the tax authority, an accountant or a scholar.

### Reference data: Sri Lanka (verified December 2026)

| Year of assessment | Status | Personal relief | Brackets (on taxable income) |
|---|---|---|---|
| 2025/26 and 2026/27 (1 Apr – 31 Mar) | Enacted | Rs 1,800,000 | First 1,000,000 @ 6% · next 500,000 @ 18% · next 500,000 @ 24% · next 500,000 @ 30% · balance @ 36% |
| 2027/28 (from 1 Apr 2027) | **Proposed** in Budget 2027 (12 Nov 2026), not yet law | Rs 1,950,000 | Adds a 12% band and widens bands to 600,000. **Do not seed exact slabs until the Inland Revenue (Amendment) Act is gazetted.** Add them as a new profile then. |

Sources: CMA Sri Lanka tax rate card YA 2025/26; Budget 2027 coverage (Newswire, KPMG Budget Highlights 2027, MiHCM). **Check the Inland Revenue Department (ird.gov.lk) before release.**

Limits to state in the app: the engine covers **progressive tax on general income**. It does not handle special-rate income such as capital gains, final withholding taxes, foreign-currency concessions, or employer APIT reconciliation. Users mark that kind of income as "not taxable here" and handle it separately.

---

## 3. Tech stack

Versions were pinned on 11 December 2026. `npm run upgrade:latest` moves everything to the newest compatible release (except Prisma, which stays on v7).

| Layer | Choice | Version | Why |
|---|---|---|---|
| Runtime | **Node.js** | 24 LTS (min 22.18) | Required by Next.js 16 and Prisma 7. |
| Framework | **Next.js (App Router) + TypeScript** | 16.5 / TS 5.9+ | React screens and a Node.js server in one project. No separate Vite or Express is needed. |
| UI library | **React** | 19.2 | |
| Styling | **Tailwind CSS** | 4.3 | Configured in CSS (`src/app/globals.css`); there is no `tailwind.config.js`. |
| UI components | **shadcn/ui** (Radix primitives) | CLI `shadcn@latest` | Accessible components copied into `src/components/ui`, so you can restyle them freely. |
| Forms | **React Hook Form + Zod** | 7.x / 4.6 | One validation schema, used on both the client and the server. |
| Database | **PostgreSQL** (free on **Neon**) | — | Reliable and has an exact `NUMERIC` type. |
| ORM | **Prisma ORM 7** + `@prisma/adapter-pg` | 7.10 | Type-safe queries and migrations. Prisma 7 needs `prisma.config.ts` and a driver adapter. **Not Prisma 8**: that is a complete rewrite with a different API. |
| Money maths | **decimal.js** | 10.x | Exact decimal arithmetic. |
| Auth | **Clerk** (`@clerk/nextjs`) | 7.10 | The easiest secure sign-in for beginners (email, Google). Next.js 16 uses `src/proxy.ts` (it was `middleware.ts` before). |
| Charts | **Recharts** | 3.x | Simple React charts. |
| Dates | **date-fns** | 4.x | Formatting. The engines do their own UTC date maths. |
| Theme | **next-themes** | 0.4 | Dark (default) and light mode. |
| Icons | **lucide-react** | latest | One consistent icon set. |
| Unit tests | **Vitest** | 5.1 | Tests the tax and zakat engines. |
| End-to-end tests | **Playwright** (optional) | latest | Clicks through the real app in a browser. |
| Code quality | ESLint 9 + Prettier 3 | — | Lint and auto-format on save. |
| Editor | **VS Code + Claude** | — | Writes and explains code with you. |
| Version control | **Git + GitHub** | — | History, backups and hosting later. |

**Secrets** live in `.env.local`. Next.js loads it automatically, and `prisma.config.ts` and `prisma/seed.ts` load it with `dotenv`. It is in `.gitignore`. `.env.example` is the safe template that does get committed.

---

## 4. Architecture

```
┌───────────────────────────── Browser (phone / laptop) ─────────────────────────────┐
│  Next.js pages (React)                                                              │
│  Dashboard · Transactions · Tax · Zakat · Wealth · Settings/Tax profiles · Reports │
└───────────────┬─────────────────────────────────────────────────────────────────────┘
                │  Server Actions / Route Handlers (Node.js, same project)
┌───────────────▼─────────────────────────────────────────────────────────────────────┐
│  Server layer  (src/server)                                                         │
│   • checks the user is signed in (Clerk)                                            │
│   • validates input (Zod)                                                           │
│   • loads data → calls engines → returns results                                    │
│                                                                                     │
│  Engines  (src/lib/engines)  ← pure functions, no database, fully unit-tested       │
│   • tax.ts    calculateAnnualTax(), getTaxYearRange(), projectAnnualIncome()        │
│   • zakat.ts  computeZakatableWealth(), computeNisab(), evaluateHawl()              │
└───────────────┬─────────────────────────────────────────────────────────────────────┘
                │  Prisma
┌───────────────▼──────────────┐
│  PostgreSQL (Neon)           │
└──────────────────────────────┘
```

**Golden rule:** the engines never touch the database or the UI. They take numbers in and give numbers out. That makes them simple to test and simple to trust.

### Folder structure

```
mizan/
├─ SYSTEM.md                  ← this file (source of truth)
├─ CLAUDE.md                  ← rules Claude follows
├─ README.md                  ← quick start
├─ docs/
│  ├─ PROMPTS.md              ← kickoff prompt + one prompt per phase
│  └─ design-reference.png    ← visual reference (section 8)
├─ .env.local                 ← secrets, NEVER committed
├─ .env.example               ← template without values (committed)
├─ package.json · tsconfig.json · next.config.ts · postcss.config.mjs
├─ eslint.config.mjs · vitest.config.ts · components.json (shadcn) · .prettierrc.json
├─ prisma.config.ts           ← Prisma 7 config (DB URL, migrations, seed)
├─ prisma/
│  ├─ schema.prisma
│  ├─ seed.ts                 ← preset tax profiles + default categories
│  └─ migrations/             ← created by `npm run db:migrate`
├─ src/
│  ├─ proxy.ts                ← Clerk route protection (Phase 3)
│  ├─ generated/prisma/       ← generated Prisma client (git-ignored)
│  ├─ app/
│  │  ├─ globals.css          ← design tokens (section 8.1)
│  │  ├─ layout.tsx           ← font, theme provider (+ Clerk in Phase 3)
│  │  ├─ page.tsx             ← starter page → landing page in Phase 4
│  │  ├─ (auth)/sign-in, sign-up
│  │  └─ (app)/               ← signed-in area with shared shell layout
│  │     ├─ dashboard · entries · tax · zakat · wealth · reports
│  │     └─ settings/ (+ tax-profiles/)
│  ├─ components/
│  │  ├─ ui/                  ← shadcn components (Phase 4)
│  │  ├─ theme-provider.tsx · theme-toggle.tsx
│  │  └─ ...                  ← app components (StatCard, Gauge, MoneyInput, BracketTable…)
│  ├─ hooks/
│  ├─ lib/
│  │  ├─ db.ts                ← Prisma client (server only)
│  │  ├─ money.ts             ← Decimal helpers + currency formatting
│  │  ├─ utils.ts             ← cn() class helper
│  │  ├─ validation.ts        ← Zod schemas (Phase 2)
│  │  └─ engines/
│  │     ├─ tax.ts · zakat.ts
│  │     └─ __tests__/tax.test.ts · zakat.test.ts
│  └─ server/                 ← server actions: user, transactions, tax-profiles, wealth, zakat
└─ public/
```

---

## 5. Database design

The real file is `prisma/schema.prisma`, reproduced below. If the two ever differ, the file wins. With Prisma 7 the database URL lives in `prisma.config.ts`, not in the schema, and the client is generated into `src/generated/prisma`.

```prisma
// Mizan database schema (Prisma ORM 7).
// The connection URL lives in prisma.config.ts, not here (Prisma 7 rule).
// After changing this file run:  npm run db:migrate -- --name what_you_changed

generator client {
  provider = "prisma-client"
  output   = "../src/generated/prisma"
}

datasource db {
  provider = "postgresql"
}

enum TxType {
  INCOME
  EXPENSE
}

enum ProfileStatus {
  ENACTED
  PROPOSED
  CUSTOM
}

enum NisabStandard {
  GOLD
  SILVER
}

enum ZakatMethod {
  ANNUAL_WEALTH
  ON_RECEIPT
}

enum HawlRule {
  START_AND_END // Hanafi: only wealth at the start and end of the hawl matters
  CONTINUOUS // wealth must stay at or above nisab for the whole hawl
}

enum AssetKind {
  CASH
  BANK
  GOLD
  SILVER
  INVESTMENT
  BUSINESS_STOCK
  RECEIVABLE
  OTHER
}

enum Metal {
  GOLD
  SILVER
}

model User {
  id            String        @id @default(cuid())
  clerkId       String        @unique
  name          String?
  email         String?
  currency      String        @default("LKR")
  locale        String        @default("en-LK")
  taxProfileId  String?
  taxProfile    TaxProfile?   @relation("ActiveProfile", fields: [taxProfileId], references: [id], onDelete: SetNull)
  zakatEnabled  Boolean       @default(true)
  nisabStandard NisabStandard @default(GOLD)
  zakatMethod   ZakatMethod   @default(ANNUAL_WEALTH)
  hawlRule      HawlRule      @default(START_AND_END)
  hawlStartDate DateTime?     @db.Date
  transactions  Transaction[]
  assets        Asset[]
  liabilities   Liability[]
  zakatRecords  ZakatRecord[]
  taxPayments   TaxPayment[]
  categories    Category[]
  ownProfiles   TaxProfile[]  @relation("OwnedProfiles")
  createdAt     DateTime      @default(now())
  updatedAt     DateTime      @updatedAt
}

/// A set of tax rules for one country and period. ownerId = null means a built-in preset (read-only).
model TaxProfile {
  id             String        @id @default(cuid())
  ownerId        String?
  owner          User?         @relation("OwnedProfiles", fields: [ownerId], references: [id], onDelete: Cascade)
  name           String
  countryCode    String // ISO 3166-1 alpha-2, e.g. "LK"
  currency       String // ISO 4217, e.g. "LKR"
  yearStartMonth Int // 1-12
  yearStartDay   Int // 1-31
  personalRelief Decimal       @db.Decimal(14, 2)
  status         ProfileStatus
  sourceUrl      String?
  sourceNote     String?
  validFrom      DateTime      @db.Date
  validTo        DateTime?     @db.Date
  brackets       TaxBracket[]
  activeFor      User[]        @relation("ActiveProfile")
  createdAt      DateTime      @default(now())
  updatedAt      DateTime      @updatedAt

  @@index([ownerId])
}

model TaxBracket {
  id        String     @id @default(cuid())
  profileId String
  profile   TaxProfile @relation(fields: [profileId], references: [id], onDelete: Cascade)
  order     Int // 1, 2, 3 ...
  width     Decimal?   @db.Decimal(14, 2) // null = "balance" (last bracket only)
  rate      Decimal    @db.Decimal(6, 4) // 0.0600 = 6%

  @@unique([profileId, order])
}

/// Income/expense categories. ownerId = null means a default category for everyone.
model Category {
  id      String  @id @default(cuid())
  ownerId String?
  owner   User?   @relation(fields: [ownerId], references: [id], onDelete: Cascade)
  name    String
  type    TxType

  @@index([ownerId])
}

model Transaction {
  id        String   @id @default(cuid())
  userId    String
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  date      DateTime @db.Date
  type      TxType
  category  String
  amount    Decimal  @db.Decimal(14, 2) // always positive; `type` gives the direction
  taxable   Boolean  @default(true) // only used for INCOME
  note      String?
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([userId, date])
}

/// Tax the user has already paid or had deducted (e.g. APIT/PAYE, quarterly payments).
model TaxPayment {
  id        String   @id @default(cuid())
  userId    String
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  date      DateTime @db.Date
  amount    Decimal  @db.Decimal(14, 2)
  note      String?
  createdAt DateTime @default(now())

  @@index([userId, date])
}

model Asset {
  id        String    @id @default(cuid())
  userId    String
  user      User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  kind      AssetKind
  label     String
  amount    Decimal?  @db.Decimal(14, 2) // money assets
  grams     Decimal?  @db.Decimal(10, 3) // GOLD / SILVER
  karat     Int? // gold purity: 24, 22, 21, 18 ...
  purity    Decimal?  @db.Decimal(5, 4) // silver purity, e.g. 0.9250 (sterling); null = pure
  zakatable Boolean   @default(true)
  updatedAt DateTime  @updatedAt

  @@index([userId])
}

model Liability {
  id            String  @id @default(cuid())
  userId        String
  user          User    @relation(fields: [userId], references: [id], onDelete: Cascade)
  label         String
  amount        Decimal @db.Decimal(14, 2)
  dueWithinYear Boolean @default(true) // only these are deducted for zakat

  @@index([userId])
}

/// Price of PURE (24k / .999) metal per gram, per day and currency.
model MetalPrice {
  id           String   @id @default(cuid())
  date         DateTime @db.Date
  metal        Metal
  currency     String
  pricePerGram Decimal  @db.Decimal(14, 2)
  source       String // "manual" or the API name

  @@unique([date, metal, currency])
}

model ZakatRecord {
  id              String    @id @default(cuid())
  userId          String
  user            User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  hawlStart       DateTime  @db.Date
  hawlEnd         DateTime  @db.Date
  zakatableWealth Decimal   @db.Decimal(14, 2)
  nisabValue      Decimal   @db.Decimal(14, 2)
  amountDue       Decimal   @db.Decimal(14, 2)
  amountPaid      Decimal   @default(0) @db.Decimal(14, 2)
  paidAt          DateTime?
  createdAt       DateTime  @default(now())

  @@index([userId])
}
```

**Seed data (`prisma/seed.ts`, run with `npm run db:seed`)**
- Tax profiles *Sri Lanka 2025/26* and *Sri Lanka 2026/27*: status `ENACTED`, relief 1,800,000, tax year starting 1 April, with the brackets from section 2. They use fixed ids `preset-lk-2025-26` and `preset-lk-2026-27`.
- A *Blank template* profile (`preset-blank`).
- 16 default categories:
  - Income: Salary, Business, Freelance, Rental, Tours, Investment, Gift, Other income.
  - Expenses: Food, Transport, Utilities, Rent, Business expense, Health, Education, Other expense.
- Add other countries only from their official tax authority pages, with `sourceUrl` filled in.

---

## 6. Tax engine — how tax is calculated

### 6.1 Tax year

Each profile has a start month and day. For Sri Lanka that is 1 April, so YA 2026/27 runs from 1 Apr 2026 to 31 Mar 2027. `getTaxYearRange(profile, date)` returns the start and end of the tax year that contains `date`.

### 6.2 Income counted

`taxableIncome` for the year = the sum of `Transaction.amount` where `type = INCOME`, `taxable = true`, and the date falls inside the tax-year range.

> Expenses are **not** deducted automatically, because tax rules on deductions differ between countries and types of income. If needed later, add a `deductible` flag and a per-profile rule.

### 6.3 Progressive brackets (the core function)

This is implemented in **`src/lib/engines/tax.ts`**. Its exported functions are:

| Function | Purpose |
|---|---|
| `validateTaxRules(rules)` | Throws `TaxRulesError` if the brackets are invalid: a "balance" bracket that is not last, a last bracket with a width, a rate outside 0–100%, or a width ≤ 0. |
| `calculateAnnualTax(grossIncome, { personalRelief, brackets })` | Returns `{ taxableIncome, totalTax, effectiveRate, marginalRate, breakdown[] }`. |
| `getTaxYearRange(startMonth, startDay, date)` | Returns `{ start, end, label }`, e.g. 1 Apr 2026 – 31 Mar 2027, "2026/27". |
| `daysElapsed`, `daysInRange`, `projectAnnualIncome` | Straight-line projection of the year's income. |
| `monthsRemaining`, `monthlySetAside` | Suggested amount to set aside each month. |

How it works: taxable income = max(gross − relief, 0). It then walks through the brackets in order, taking `min(remaining, width)` from each one (or everything left for the "balance" bracket) and multiplying that slice by its rate. The total is rounded half-up to 2 decimals. All of this uses `Decimal`.

### 6.4 To-date vs. projected

Daily income goes up and down, so the Tax page shows two figures:

- **Tax on income to date.** `calculateAnnualTax(incomeSoFar, ...)`. This is what you owe if you earn nothing more this year.
- **Projected full-year tax.** It projects `incomeSoFar ÷ daysElapsed × daysInYear` and runs the engine on that. It is labelled *projection*, and the user can type in their own expected annual income instead.
- **Suggested monthly set-aside** = (projected tax − tax already marked as paid) ÷ months left in the tax year.

### 6.5 Required unit tests (Sri Lanka 2026/27, relief Rs 1,800,000)

| Annual income | Taxable | Expected tax | How |
|---|---|---|---|
| 1,500,000 | 0 | **0.00** | Below relief |
| 1,800,000 | 0 | **0.00** | Exactly at relief |
| 3,000,000 | 1,200,000 | **96,000.00** | 1,000,000×6% + 200,000×18% |
| 4,300,000 | 2,500,000 | **420,000.00** | 60,000 + 90,000 + 120,000 + 150,000 (matches the published Daily FT example) |
| 6,000,000 | 4,200,000 | **1,032,000.00** | 420,000 + 1,700,000×36% |

Also test that invalid brackets are rejected (`null` width not in last place, negative rate, rate above 1), and that decimals such as income 1,800,000.50 are handled.

### 6.6 Editing tax rules (any country)

On **Settings → Tax profiles** the user can:
- see the built-in presets, which are read-only and show their status and source
- **Duplicate** a preset to customise it, or **Create new** from the blank template
- edit the name, country, currency, tax-year start, relief and brackets in an editable table (add or remove rows; rate entered as a %, stored as a decimal)
- see a **live preview**: type a sample income and the breakdown updates as you edit
- set the active profile

Validation is done with Zod: brackets must be in order, only the last can be "balance", rates must be between 0 and 100%, and widths must be greater than 0.

---

## 7. Zakat engine — how zakat is calculated

> Zakat rulings differ between madhabs. The defaults below are the widely used ones, and the alternatives are settings. The app shows: *"Confirm your calculation with a qualified scholar."*

### 7.1 Inputs

- **Assets** marked zakatable: cash, bank, investments, business stock and receivables, at their money amount; plus gold and silver in grams × price per gram × purity (karat ÷ 24).
- **Liabilities** with `dueWithinYear = true`, which are deducted.
- **Metal price per gram** in the user's currency. It is **entered manually by default** from a trusted local source, because local gold prices often differ from the international spot price. An automatic price API can be added later.

### 7.2 Formulas

```
zakatableWealth = Σ money assets + Σ (grams × pricePerGram × karat/24) − Σ liabilities due within a year
nisab           = 85 g × gold price      (GOLD standard, default)
                = 595 g × silver price   (SILVER standard)
zakatDue        = zakatableWealth × 2.5%   — only if zakatableWealth ≥ nisab when the hawl completes
hawl            = 1 lunar year ≈ 354 days from the date wealth first reached nisab
```

### 7.3 Hawl logic (`evaluateHawl`)

| Situation | `START_AND_END` (Hanafi, default) | `CONTINUOUS` |
|---|---|---|
| No hawl started, wealth ≥ nisab | Start the hawl today | Start the hawl today |
| Hawl running, wealth drops below nisab mid-year | Keep going; only start and end matter | Reset the hawl |
| Wealth drops to **zero** | Reset | Reset |
| 354 days reached, wealth ≥ nisab | **Zakat due** → create a `ZakatRecord` and start the next hawl | Same |
| 354 days reached, wealth < nisab | No zakat; reset the hawl | Same |

**`ON_RECEIPT` method (optional setting):** some scholars allow paying 2.5% on income when it is received. With this setting, each income entry shows its 2.5%, and the totals are tracked separately.

### 7.3a Engine functions (`src/lib/engines/zakat.ts`)

| Function | Purpose |
|---|---|
| `metalValue(asset, prices)` | grams × pure price × karat/24 (gold) or × purity (silver). |
| `computeZakatableWealth({ assets, liabilities, prices })` | Returns `{ money, gold, silver, deductions, total }`. Skips assets with `zakatable: false`, and `total` is never below 0. |
| `computeNisab(standard, pricePerGram)` | 85 g (gold) or 595 g (silver) × price. |
| `zakatOn(amount)` | 2.5%, rounded to 2 decimals. |
| `evaluateHawl({ hawlStartDate, today, wealth, nisab, rule })` | Returns a `status` (`BELOW_NISAB`, `STARTED`, `IN_PROGRESS`, `RESET` or `DUE`), plus the `hawlStartDate` to save, days elapsed and remaining, and `zakatDue`. |

### 7.4 Required unit tests

- Wealth below nisab → no zakat due.
- Wealth of 2,000,000 ≥ nisab, hawl complete → due **50,000.00**.
- Gold: 100 g of 22k at Rs 30,000/g → 100 × 30,000 × 22/24 = **2,750,000.00** zakatable.
- Liabilities due within a year are deducted; long-term ones are not.
- Hawl day counting: day 353 not due, day 354 due.
- Both hawl rules with a dip below nisab in the middle of the year.

---

## 8. Design system — "Warm Dark Glass"

The interface follows the reference screenshot in **`docs/design-reference.png`**, which is already in the repo so Claude in VS Code can look at it. The style is premium and calm, like a private-banking desk:

- a warm dark olive background
- floating rounded panels made of soft glass
- one **lime** accent for actions and the active state
- one **gold** accent for gauges and highlights

It looks hand-designed because it is specific and consistent. Copy the *style*, not the content: Mizan is about tax and zakat, not loans.

### 8.1 Design tokens (already set up in `src/app/globals.css`)

| Token | Dark (default) | Light | Used for |
|---|---|---|---|
| `--bg-outer` | `#0B0B09` | `#ECEBE4` | Behind the app frame |
| `--bg-app` | gradient `#2B2A21 → #1C1C16` (top-left → bottom-right) | `#F6F5EF` | App frame (only gradient in the app) |
| `--panel` | `rgba(24,24,19,0.72)` + `backdrop-blur: 20px` | `rgba(255,255,255,0.85)` | Sidebar, top bar, cards |
| `--panel-raised` | `rgba(255,255,255,0.05)` | `#FFFFFF` | Inputs, ghost buttons, chips |
| `--border` | `rgba(255,255,255,0.07)` | `rgba(20,20,10,0.08)` | 1px borders on everything |
| `--text` | `#F3F1E7` | `#1A1A12` | Headings, numbers |
| `--text-muted` | `#A3A08E` | `#6B6A5C` | Labels, descriptions, meta lines |
| `--accent` | `#D8F45A` (lime) | `#C6E83A` | Primary buttons, active nav, badges |
| `--accent-fg` | `#1A1C0C` | `#1A1C0C` | Text/icons on lime |
| `--gold` | `#E9C75B` | `#C9A436` | Gauges, logo tile, progress fills |
| `--success` | `#7BD88F` | `#2F9E57` | Status dots ("Current", "On track") |
| `--danger` | `#F07B6B` | `#C8463A` | Expenses, overdue |
| `--shadow` | `0 20px 60px -20px rgba(0,0,0,.6)` | `0 10px 30px -12px rgba(30,30,10,.15)` | Floating panels |

**Radius:** app frame 28px · panels and cards 22px · buttons and inputs 14px · chips and badges are fully rounded (pills) · thumbnails 14px.
**Spacing:** 8px grid. Panels have 20–24px padding, with a 12–16px gap between panels. The whole app sits inside a frame with a 12px margin, so it looks like it floats.

### 8.2 Typography

- **Font:** **Outfit** (rounded geometric sans, closest to the reference), loaded with `next/font/google`. Fallback: Figtree.
- **Page title:** 36–40px, weight 500, letter-spacing −0.02em (like "Casa Duna").
- **Big numbers** (like "63.8%"): 32–40px, weight 600, `tabular-nums`.
- **Body text:** 14px, weight 400. **Labels and meta lines:** 12–13px, `--text-muted`.
- All money uses `tabular-nums` and `Intl.NumberFormat` (e.g. `Rs 1,032,000.00`).

### 8.3 Layout (desktop ≥ 1024px)

```
┌ app frame (rounded 28px, warm gradient) ─────────────────────────────────────────┐
│ ┌ Sidebar panel ┐ ┌ Top bar panel ──────────────────────────────────────────────┐ │
│ │ [■] Mizan     │ │ Mizan › Dashboard      [🔍 Search entries…  ⌘K] [+ New] ☀ 🔔│ │
│ │  Tax & zakat  │ └──────────────────────────────────────────────────────────────┘ │
│ │               │  YA 2026/27 · Sri Lanka · LKR            ← meta line (muted)    │
│ │ ▌Dashboard ▐  │  Good afternoon, Saif                    ← page title           │
│ │  Entries   (3)│  One line summary of the year so far.    [Export] [Profile] [+ Add entry] │
│ │  Tax        › │ ┌ Hero card (wide) ──────────────────────┐ ┌ Gauge card ───────┐ │
│ │  Zakat     (1)│ │ chips: ● On track · 214 entries        │ │ Zakat vs nisab    │ │
│ │  Wealth     › │ │ Income vs expenses, 12-month chart     │ │   semicircle gauge│ │
│ │  Reports      │ │                                        │ │   212%  of nisab  │ │
│ │ ───────────   │ ├────────────────────────────────────────┤ │ Hawl  Due   Rate  │ │
│ │  Settings   › │ │ ‹ [Apr][May][Jun]…[Mar]  8 of 12 ›     │ │ d212  Rs50k 2.5%  │ │
│ │ ( SA ) Saif   │ └ month strip ───────────────────────────┘ └───────────────────┘ │
│ └───────────────┘  [Stat] [Stat] [Stat] [Stat]   then recent entries table          │
└──────────────────────────────────────────────────────────────────────────────────────┘
```

### 8.4 Components (copy these from the reference)

- **Sidebar.** A floating panel. At the top, a **gold rounded-square logo tile** with the app name and a muted subtitle ("Tax & zakat desk"), plus a collapse button. Nav items are an icon plus a label, 44px high.
  - The **active item** is a full **lime pill** with dark text.
  - **Count badges** are small lime circles (e.g. entries needing review, zakat due), and chevrons show sub-pages.
  - A divider sits above Settings.
  - A **user card** at the bottom shows a gold avatar with initials, the name and a muted role.
- **Top bar.** A floating panel with a breadcrumb ("Mizan › Tax") and a **search field** with a `⌘K` key hint that opens a command menu (shadcn `Command`). There is a **lime "+ New" button**, a theme toggle (sun/moon) and a bell with a lime count badge.
- **Page header.** A muted **meta line** (`YA 2026/27 · Sri Lanka · LKR`), a large **title** and a one-sentence description. On the right sit **ghost pill buttons** (icon + label, `--panel-raised`, 1px border) and one **lime primary button**.
- **Status chips.** Dark translucent pills with a coloured dot (`● On track`, `● Zakat due`, `● Proposed rules`), placed over the top-left of cards like in the reference.
- **Gauge card.** The signature element. It has a semicircle gauge drawn in SVG:
  - a gold arc on a dark track, with tick marks and a needle
  - a large % value with a muted caption under it
  - a status chip at the top right
  - a row of **three mini stats** at the bottom (label muted, value bold)

  Use it for:
  - **Zakat:** wealth as % of nisab, with mini stats for hawl day, amount due and rate.
  - **Tax:** set aside vs projected tax, with mini stats for paid, remaining and effective rate.
- **Hero card.** A large rounded card. Where the reference has a photo, Mizan shows the **income vs expenses chart** (Recharts bars: lime for income, muted for expenses, with no grid lines except a faint baseline).
- **Strip carousel.** A panel docked to the bottom of the hero card: ‹ prev, a row of **month tiles** (Apr…Mar of the tax year, with the selected one outlined in lime), a counter ("8 of 12 / months"), and next ›. Clicking a month filters the page.
- **Stat cards.** Small panels with a muted label, a big tabular number, and a tiny trend line in the muted colour.
- **Tables.** No outer border. Rows are 48px with a 1px `--border` divider and a hover of `--panel-raised`. Amounts are right-aligned and tabular, with income in `--text` and expenses in `--danger`.
- **Forms.** Inputs use `--panel-raised` with a 14px radius and a lime focus ring. Adding an entry opens a **sheet**: from the right on desktop, from the bottom on mobile.

### 8.5 Screen mapping

| Screen | Hero area | Right card | Below |
|---|---|---|---|
| Dashboard | 12-month income/expense chart + month strip | Gauge: zakat % of nisab | 4 stat cards, recent entries |
| Entries | Filter bar + table | — | Pagination |
| Tax | Bracket breakdown (stacked horizontal bar per bracket) | Gauge: set aside vs projected tax | Profile card with source link and status chip |
| Zakat | Hawl timeline (day X of 354) | Gauge: wealth % of nisab | Assets/liabilities summary, payment history |
| Wealth | Assets table | Metal price card (gold/silver per gram, date) | Liabilities table |
| Settings → Tax profiles | Bracket editor table | Live preview gauge (effective rate) | Presets list with status chips |

### 8.6 Responsive

- **Desktop (≥1024px):** the full layout above.
- **Tablet (640–1023px):** the sidebar collapses to icons only (lime active square), the gauge card drops below the hero, and the stat cards sit 2 × 2.
- **Mobile (<640px):**
  - The frame margin goes to 0.
  - The top bar shows the logo tile, a search icon and the bell.
  - The sidebar becomes a **floating bottom nav pill**: Dashboard, Entries, a **lime round + button**, Tax, Zakat.
  - Cards stack in a single column, and the month strip scrolls sideways.
  - Tables turn into stacked rows, and sheets open from the bottom.
- Touch targets are at least 44px. Test at 375, 768 and 1280px.

### 8.7 Motion and polish

- Transitions take 150–200ms with ease-out. The gauge needle animates from 0 on load (600ms).
- Skeletons are shimmer-free `--panel-raised` blocks.
- Visible focus rings (2px lime) and contrast of at least 4.5:1 for all text.
- Icons are **Lucide** at 18px with a 1.75 stroke. **No emojis** anywhere in the UI.
- The only gradient is the app frame background. Cards are flat glass.

### 8.8 Avoid (these give away an AI-generated look)

Purple/blue gradients · glowing neon borders · emoji icons · centred "Supercharge your…" hero text · every card the same size · random accent colours · rounded corners that differ from screen to screen · stock 3D illustrations.

---

## 9. Step-by-step build guide (beginner)

You are starting from the **starter zip**, so the setup work is already done. The short version is in `README.md`, and the prompts are in `docs/PROMPTS.md`.

### 9.1 What the starter already contains

| Done for you | Where |
|---|---|
| Next.js 16 + React 19 + TypeScript config | `package.json`, `tsconfig.json`, `next.config.ts` |
| Tailwind v4 with the full design-token set (dark and light) | `src/app/globals.css` |
| shadcn/ui config (components get added in Phase 4) | `components.json` |
| Prisma 7 schema, config and seed (Sri Lanka presets + categories) | `prisma/`, `prisma.config.ts` |
| Tax and zakat engines with 34 passing tests | `src/lib/engines/` |
| Money helpers (Decimal, currency formatting) | `src/lib/money.ts` |
| ESLint, Prettier, Vitest and VS Code settings | config files, `.vscode/` |
| Secrets file with empty placeholders | `.env.local` (git-ignored) and `.env.example` |
| Rules for Claude, prompts for each phase, design reference | `CLAUDE.md`, `docs/` |

### 9.2 Install the tools (one time only)

1. **Node.js 24 LTS** from nodejs.org. Check with `node -v`.
2. **Git** from git-scm.com. Then set your name and email:
   ```bash
   git config --global user.name "Your Name"
   git config --global user.email "you@example.com"
   ```
3. **VS Code** with the Claude extension, signed in to **GitHub** (Accounts icon at the bottom left).

> To open a terminal in VS Code, press **Ctrl + `** (the backtick key, below Esc).

### 9.3 Open, install and run

1. Unzip to e.g. `Documents/mizan`.
2. In VS Code, go to **File → Open Folder** and pick `mizan`. Accept the recommended extensions.
3. In the terminal:
   ```bash
   npm install       # downloads packages and generates the Prisma client
   npm test          # 34 engine tests should pass
   npm run dev       # open http://localhost:3000
   ```
   The starter page shows **"Setup is running"** and **LKR 420,000.00**, which is the engine's result for income of 4.3M.

### 9.4 Put it on GitHub

1. Open **Source Control** and click **Publish to GitHub**, choosing **private**.
2. Make sure `.env.local` is **not** in the file list.

### 9.5 Build with Claude, phase by phase

1. Paste the **Kickoff prompt** from `docs/PROMPTS.md` into Claude in VS Code. It starts with Phase 0, which checks your setup and upgrades every package to its newest version.
2. After each phase:
   - Test what Claude lists.
   - Commit (Source Control → message → **Commit** → **Sync Changes**).
   - Type **`next phase`**.

| Phase | What gets built | You need |
|---|---|---|
| 0 | Setup check and package upgrade | — |
| 1 | Database tables + seed | A **Neon** account, with both connection strings in `.env.local` |
| 2 | Engine walkthrough + Zod validation | — |
| 3 | Sign-in | A **Clerk** account, with both keys in `.env.local` |
| 4 | App shell + design (sidebar, top bar, gauge, dashboard layout) | — |
| 5 | Daily entries | — |
| 6 | Tax profile editor (any country) | — |
| 7 | Tax page | — |
| 8 | Wealth + metal prices | — |
| 9 | Zakat | — |
| 10 | Dashboard with real data | — |
| 11 | Reports (CSV, printable summary) | — |
| 12 | Polish + full testing | — |

### 9.6 Getting the keys (when Claude asks)

- **Neon** (Phase 1):
  1. On neon.tech, create a project called **mizan**, then click **Connect**.
  2. Copy the **pooled** string (its host contains `-pooler`) into `DATABASE_URL`.
  3. Turn pooling off and copy the **direct** string into `DIRECT_URL`.
- **Clerk** (Phase 3):
  1. On dashboard.clerk.com, create an application with **Email** and **Google**.
  2. Go to **API keys** and copy the two values into `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`.
- After editing `.env.local`, stop the dev server (**Ctrl + C**) and run `npm run dev` again.

### 9.7 When something goes wrong

- Copy the **full error** from the terminal or browser into Claude and ask: *"Explain this simply and fix it."*
- If a change breaks things, go to Source Control and discard it, or ask Claude to go back to the last commit. This is why you commit after every phase.
- If tests fail after a change to an engine, do **not** continue until `npm test` is green.

## 10. Testing before hosting

Everything below runs on your own computer.

### 10.1 Automated

```bash
npm test               # engine unit tests — must all pass
npm run typecheck      # TypeScript errors
npm run lint           # code quality
npm run build          # production build must succeed with no errors
npm start              # runs the production build locally at localhost:3000
```

Optional: Playwright end-to-end tests (`npm init playwright@latest`). Ask Claude to write one test that signs in, adds an entry and checks the tax page.

### 10.2 Manual checklist

- [ ] Sign up, sign out, sign in. A second account **cannot** see the first account's data.
- [ ] Add, edit and delete an entry. The totals update.
- [ ] Enter income totalling 4,300,000 in YA 2026/27. The Tax page shows **Rs 420,000.00**.
- [ ] Mark an income entry as non-taxable. It is left out of the tax total.
- [ ] Duplicate the Sri Lanka profile, change a rate, and check the preview and Tax page change.
- [ ] Create a profile for another country. The currency and tax-year start are respected.
- [ ] Zakat: wealth below nisab shows "not due". Above nisab with a back-dated hawl shows 2.5%.
- [ ] Bad input (negative amount, letters, a future year) shows friendly errors.
- [ ] CSV export opens correctly in Excel.
- [ ] Dark and light mode both match section 8.1. The gauge, chips and lime active states look like the reference.

### 10.3 Responsive

1. In Chrome, press **F12**, then **Ctrl + Shift + M** for device mode. Check at **375 px** (phone), **768 px** (tablet) and **1280 px** (desktop).
2. **Test on your real phone** on the same Wi-Fi:
   ```bash
   npm run dev -- -H 0.0.0.0
   ```
   Then open `http://YOUR-PC-IP:3000` on the phone. Find your IP with `ipconfig` on Windows.
3. In Chrome DevTools, run **Lighthouse**. Aim for 90+ in Accessibility and Best Practices.

---

## 11. Git & GitHub workflow

- **Commit after every working step**, in Source Control: write a message → **Commit** → **Sync Changes**.
- Use clear messages, for example `feat: tax profile editor`, `fix: hawl reset logic`, `test: zakat gold purity`.
- **Optional, but good practice:** work on a branch for each feature (`git checkout -b feat/zakat`), push it, open a Pull Request on GitHub and merge it.
- **Never commit** `.env.local` or anything with keys. If you commit one by accident, rotate the keys in Neon and Clerk straight away.
- `.env.example` holds the variable names without values, so others know what is needed. Keep it updated when you add a new variable.

---

## 12. Hosting (later)

Only do this once everything in section 10 passes.

- **Vercel** (recommended for Next.js) is the simplest option.
  1. Import the GitHub repo and add the same variables as in `.env.local` under Project → Settings → Environment Variables.
  2. Use a separate Neon **production** branch and Clerk **production** keys.
  3. Every push to `main` then deploys automatically.
- A VPS (DigitalOcean, Hetzner) with Node and PM2 also works. Shared cPanel hosting is **not** a good fit for a Next.js server app.
- Before going live: set up a custom domain, run `npx prisma migrate deploy` against the production database (using its `DIRECT_URL`), and turn on Neon backups.

---

## 13. Glossary

| Term | Meaning |
|---|---|
| **Tax profile** | A set of tax rules: relief, brackets, currency and tax-year start. |
| **Personal relief** | Income that is tax-free before the brackets apply. |
| **Bracket / slab** | A band of income taxed at one rate. |
| **YA** | Year of assessment, i.e. the tax year. |
| **Nisab** | The minimum wealth (85 g gold or 595 g silver) above which zakat applies. |
| **Hawl** | One lunar year (about 354 days) of holding wealth at or above nisab. |
| **Zakatable wealth** | Assets zakat applies to, minus debts due soon. |
| **Server Action** | A Next.js function that runs on the server and is called from a form. |
| **Migration** | A versioned change to the database structure. |
| **Engine** | A pure calculation module with no database or UI, fully tested. |

---

*Disclaimer: Mizan gives estimates for planning. It is not tax, legal or religious advice. Check tax figures with the Inland Revenue Department or a qualified accountant, and zakat with a qualified scholar.*
